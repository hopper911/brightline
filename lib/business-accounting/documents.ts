import type { DocumentCategory, DocumentScanStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AccountantScope } from "./access";
import { scopeAllowsRecord, scopeWhere } from "./access";
import { DOCUMENT_CATEGORY_LABELS } from "./constants";
import { BusinessRuleError } from "./entities";
import { validateUpload } from "./file-validation";
import { scanForMalware } from "./malware-scan";
import { parseStrictDate } from "./money";
import { buildBusinessDocumentKey, deletePrivateObject, getPrivateObject, putPrivateObject, sha256 } from "./storage";

export const DOCUMENT_CATEGORIES = Object.keys(DOCUMENT_CATEGORY_LABELS) as DocumentCategory[];

export const PENDING_SCAN_REASON = "Held in quarantine until a malware scan completes.";
export const SCAN_FAILED_REASON = "The malware scan did not complete. The file remains quarantined.";
export const SCAN_UNAVAILABLE_REASON = "Malware scanning is unavailable. The file remains quarantined.";
export const CHECKSUM_MISMATCH_REASON = "The stored file does not match its recorded checksum. The file remains quarantined.";
/** @deprecated Manual release is not a malware scan. Kept so older records remain identifiable. */
export const PENDING_RELEASE_REASON = PENDING_SCAN_REASON;

export function isPendingRelease(doc: { storageStatus: string; quarantineReason: string | null }): boolean {
  return doc.storageStatus === "QUARANTINED";
}

export type ScanOutcome = {
  storageStatus: "AVAILABLE" | "QUARANTINED" | "REJECTED";
  quarantineReason: string | null;
  scanStatus: DocumentScanStatus;
  action: string;
};

export function scanOutcome(result: Awaited<ReturnType<typeof scanForMalware>>): ScanOutcome {
  if (result.status === "clean") return { storageStatus: "AVAILABLE", quarantineReason: null, scanStatus: "CLEAN", action: "scan.clean" };
  if (result.status === "infected") {
    return {
      storageStatus: "REJECTED",
      quarantineReason: `Malware scan rejected this file (${result.signature}).`,
      scanStatus: "INFECTED",
      action: "scan.infected",
    };
  }
  if (result.status === "failed") {
    return { storageStatus: "QUARANTINED", quarantineReason: SCAN_FAILED_REASON, scanStatus: "FAILED", action: "scan.failed" };
  }
  return { storageStatus: "QUARANTINED", quarantineReason: SCAN_UNAVAILABLE_REASON, scanStatus: "UNAVAILABLE", action: "scan.unavailable" };
}

function text(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

export function parseDocumentCategory(value: unknown): DocumentCategory {
  if (typeof value === "string" && (DOCUMENT_CATEGORIES as string[]).includes(value)) return value as DocumentCategory;
  throw new BusinessRuleError("Choose a document category.");
}

export type UploadInput = {
  title?: unknown;
  category: unknown;
  fileName: string;
  contentType: string;
  bytes: Buffer;
  legalEntityId?: unknown;
  brandId?: unknown;
  taxYear?: unknown;
  transactionId?: unknown;
  registrationId?: unknown;
  assetId?: unknown;
  financialAccountId?: unknown;
  requestId?: unknown;
  expiresAt?: unknown;
  retentionPolicy?: unknown;
  restricted?: unknown;
  uploadedBy?: string;
  /** When set, the upload becomes a new version of this document. */
  versionOfDocumentId?: string | null;
};

export async function uploadBusinessDocument(input: UploadInput) {
  const category = parseDocumentCategory(input.category);
  const validation = validateUpload({ fileName: input.fileName, declaredType: input.contentType, bytes: input.bytes });
  const restricted = category === "PERSONAL_TAX" || input.restricted === true || input.restricted === "on" || input.restricted === "true";
  const storageKey = buildBusinessDocumentKey(validation.safeName, "quarantine");
  const scan = validation.ok ? await scanForMalware(input.bytes, validation.safeName) : null;
  const outcome: ScanOutcome = !validation.ok
    ? { storageStatus: "REJECTED", quarantineReason: validation.reason, scanStatus: "NOT_SCANNED", action: "scan.validation_rejected" }
    : scanOutcome(scan!);
  const storageStatus = outcome.storageStatus;
  const quarantineReason = outcome.quarantineReason;
  if (input.versionOfDocumentId && !validation.ok) {
    const current = await prisma.businessDocument.findUnique({ where: { id: input.versionOfDocumentId }, select: { id: true } });
    if (!current) throw new BusinessRuleError("Document not found.", 404);
    throw new BusinessRuleError(`The replacement file failed validation and was not saved: ${validation.reason} The current version is unchanged.`, 400);
  }
  await putPrivateObject(storageKey, input.bytes, validation.ok ? validation.mimeType : "application/octet-stream");

  const taxYearRaw = text(input.taxYear, 4);
  const taxYear = taxYearRaw && /^\d{4}$/.test(taxYearRaw) ? Number(taxYearRaw) : null;
  const expiresRaw = text(input.expiresAt, 40);
  const title = text(input.title, 200) ?? validation.safeName;
  const hash = sha256(input.bytes);
  const scanFields = {
    scanStatus: outcome.scanStatus,
    scannedSha256: outcome.scanStatus === "NOT_SCANNED" ? null : hash,
    scannedAt: outcome.scanStatus === "NOT_SCANNED" ? null : new Date(),
  };

  if (input.versionOfDocumentId) {
    const documentId = input.versionOfDocumentId;
    let updated;
    try {
      updated = await prisma.$transaction(async (tx) => {
        const current = await tx.businessDocument.findUnique({ where: { id: documentId } });
        if (!current) throw new BusinessRuleError("Document not found.", 404);
        // Compare-and-set so concurrent replacements cannot interleave.
        const claimed = await tx.businessDocument.updateMany({
          where: { id: current.id, currentVersion: current.currentVersion, storageKey: current.storageKey },
          data: {
            storageKey,
            fileName: validation.safeName,
            mimeType: validation.ok ? validation.mimeType : input.contentType || "application/octet-stream",
            sizeBytes: input.bytes.length,
            sha256: hash,
            currentVersion: current.currentVersion + 1,
            storageStatus,
            quarantineReason,
            ...scanFields,
            uploadedBy: input.uploadedBy ?? "owner",
          },
        });
        if (claimed.count !== 1) {
          throw new BusinessRuleError("The document changed while the new version was uploading. Upload it again.", 409);
        }
        await tx.businessDocumentVersion.create({
          data: {
            documentId: current.id,
            version: current.currentVersion,
            storageKey: current.storageKey,
            fileName: current.fileName,
            mimeType: current.mimeType,
            sizeBytes: current.sizeBytes,
            sha256: current.sha256,
            scanStatus: current.scanStatus,
            scannedSha256: current.scannedSha256,
            scannedAt: current.scannedAt,
            uploadedBy: current.uploadedBy,
          },
        });
        return tx.businessDocument.findUniqueOrThrow({ where: { id: current.id } });
      });
    } catch (e) {
      await deletePrivateObject(storageKey).catch(() => undefined);
      throw e;
    }
    await logDocumentAccess(updated.id, input.uploadedBy ?? "owner", null, outcome.action);
    return updated;
  }

  let created;
  try {
    created = await prisma.businessDocument.create({
      data: {
        title,
        category,
        legalEntityId: text(input.legalEntityId, 64),
        brandId: text(input.brandId, 64),
        taxYear,
        transactionId: text(input.transactionId, 64),
        registrationId: text(input.registrationId, 64),
        assetId: text(input.assetId, 64),
        financialAccountId: text(input.financialAccountId, 64),
        requestId: text(input.requestId, 64),
        storageKey,
        fileName: validation.safeName,
        mimeType: validation.ok ? validation.mimeType : input.contentType || "application/octet-stream",
        sizeBytes: input.bytes.length,
        sha256: hash,
        storageStatus,
        quarantineReason,
        ...scanFields,
        restricted,
        sharedWithAccountant: false,
        expiresAt: expiresRaw ? parseStrictDate(expiresRaw) : null,
        retentionPolicy: text(input.retentionPolicy, 200),
        uploadedBy: input.uploadedBy ?? "owner",
      },
    });
  } catch (e) {
    await deletePrivateObject(storageKey).catch(() => undefined);
    throw e;
  }
  await logDocumentAccess(created.id, input.uploadedBy ?? "owner", null, outcome.action);
  return created;
}

export async function rescanBusinessDocument(id: string) {
  const doc = await prisma.businessDocument.findUnique({ where: { id } });
  if (!doc) throw new BusinessRuleError("Document not found.", 404);
  if (doc.storageStatus !== "QUARANTINED") {
    throw new BusinessRuleError("Only a quarantined document can be scanned again.", 409);
  }
  const bytes = await getPrivateObject(doc.storageKey);
  const actualHash = sha256(bytes);
  const outcome: ScanOutcome =
    doc.sha256 && actualHash === doc.sha256
      ? scanOutcome(await scanForMalware(bytes, doc.fileName))
      : { storageStatus: "QUARANTINED", quarantineReason: CHECKSUM_MISMATCH_REASON, scanStatus: "FAILED", action: "scan.checksum_mismatch" };
  // Apply the result only if the document still points at the bytes that were scanned.
  const applied = await prisma.businessDocument.updateMany({
    where: { id, storageKey: doc.storageKey, sha256: doc.sha256, storageStatus: "QUARANTINED" },
    data: {
      storageStatus: outcome.storageStatus,
      quarantineReason: outcome.quarantineReason,
      scanStatus: outcome.scanStatus,
      scannedSha256: actualHash,
      scannedAt: new Date(),
    },
  });
  if (applied.count !== 1) {
    await logDocumentAccess(id, "owner", null, "scan.stale_result_discarded");
    throw new BusinessRuleError("The document changed while it was being scanned. Scan it again.", 409);
  }
  await logDocumentAccess(id, "owner", null, outcome.action);
  return prisma.businessDocument.findUniqueOrThrow({ where: { id } });
}

export function documentVisibleToScope(
  scope: AccountantScope,
  doc: {
    legalEntityId: string | null;
    brandId: string | null;
    restricted: boolean;
    sharedWithAccountant: boolean;
    category: DocumentCategory;
    storageStatus: string;
  }
): boolean {
  if (scope.unrestricted) return true;
  if (doc.storageStatus !== "AVAILABLE") return false;
  if ((doc.restricted || doc.category === "PERSONAL_TAX") && !doc.sharedWithAccountant) return false;
  return scopeAllowsRecord(scope, { legalEntityId: doc.legalEntityId, brandId: doc.brandId });
}

export function documentScopeWhere(scope: AccountantScope): Prisma.BusinessDocumentWhereInput {
  if (scope.unrestricted) return {};
  return {
    AND: [
      scopeWhere(scope, "brandId") as Prisma.BusinessDocumentWhereInput,
      { storageStatus: "AVAILABLE" },
      {
        OR: [
          { restricted: false, category: { not: "PERSONAL_TAX" } },
          { sharedWithAccountant: true },
        ],
      },
    ],
  };
}

export async function logDocumentAccess(documentId: string, actorType: string, actorId: string | null, action: string) {
  await prisma.businessDocumentAccessLog.create({ data: { documentId, actorType, actorId, action } });
}
