import type { DocumentCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AccountantScope } from "./access";
import { scopeAllowsRecord, scopeWhere } from "./access";
import { DOCUMENT_CATEGORY_LABELS } from "./constants";
import { BusinessRuleError } from "./entities";
import { validateUpload } from "./file-validation";
import { scanForMalware } from "./malware-scan";
import { parseStrictDate } from "./money";
import { buildBusinessDocumentKey, putPrivateObject, sha256 } from "./storage";

export const DOCUMENT_CATEGORIES = Object.keys(DOCUMENT_CATEGORY_LABELS) as DocumentCategory[];

export const PENDING_SCAN_REASON = "Held in quarantine until a malware scan completes.";
export const SCAN_FAILED_REASON = "The malware scan did not complete. The file remains quarantined.";
export const SCAN_UNAVAILABLE_REASON = "Malware scanning is unavailable. The file remains quarantined.";
/** @deprecated Manual release is not a malware scan. Kept so older records remain identifiable. */
export const PENDING_RELEASE_REASON = PENDING_SCAN_REASON;

export function isPendingRelease(doc: { storageStatus: string; quarantineReason: string | null }): boolean {
  return doc.storageStatus === "QUARANTINED";
}

export function scanOutcome(result: Awaited<ReturnType<typeof scanForMalware>>): {
  storageStatus: "AVAILABLE" | "QUARANTINED" | "REJECTED";
  quarantineReason: string | null;
  action: string;
} {
  if (result.status === "clean") return { storageStatus: "AVAILABLE", quarantineReason: null, action: "scan.clean" };
  if (result.status === "infected") {
    return { storageStatus: "REJECTED", quarantineReason: `Malware scan rejected this file (${result.signature}).`, action: "scan.infected" };
  }
  if (result.status === "failed") return { storageStatus: "QUARANTINED", quarantineReason: SCAN_FAILED_REASON, action: "scan.failed" };
  return { storageStatus: "QUARANTINED", quarantineReason: SCAN_UNAVAILABLE_REASON, action: "scan.unavailable" };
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
  const outcome = !validation.ok
    ? { storageStatus: "REJECTED" as const, quarantineReason: validation.reason, action: "scan.validation_rejected" }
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

  if (input.versionOfDocumentId) {
    const current = await prisma.businessDocument.findUnique({ where: { id: input.versionOfDocumentId } });
    if (!current) throw new BusinessRuleError("Document not found.", 404);
    const nextVersion = current.currentVersion + 1;
    const updated = await prisma.$transaction(async (tx) => {
      await tx.businessDocumentVersion.create({
        data: {
          documentId: current.id,
          version: current.currentVersion,
          storageKey: current.storageKey,
          fileName: current.fileName,
          mimeType: current.mimeType,
          sizeBytes: current.sizeBytes,
          sha256: current.sha256,
          uploadedBy: current.uploadedBy,
        },
      });
      return tx.businessDocument.update({
        where: { id: current.id },
        data: {
          storageKey,
          fileName: validation.safeName,
          mimeType: validation.ok ? validation.mimeType : input.contentType || "application/octet-stream",
          sizeBytes: input.bytes.length,
          sha256: hash,
          currentVersion: nextVersion,
          storageStatus,
          quarantineReason,
          uploadedBy: input.uploadedBy ?? "owner",
        },
      });
    });
    await logDocumentAccess(updated.id, input.uploadedBy ?? "owner", null, outcome.action);
    return updated;
  }

  const created = await prisma.businessDocument.create({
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
      restricted,
      sharedWithAccountant: false,
      expiresAt: expiresRaw ? parseStrictDate(expiresRaw) : null,
      retentionPolicy: text(input.retentionPolicy, 200),
      uploadedBy: input.uploadedBy ?? "owner",
    },
  });
  await logDocumentAccess(created.id, input.uploadedBy ?? "owner", null, outcome.action);
  return created;
}

export async function rescanBusinessDocument(id: string) {
  const doc = await prisma.businessDocument.findUnique({ where: { id } });
  if (!doc) throw new BusinessRuleError("Document not found.", 404);
  if (doc.storageStatus !== "QUARANTINED") {
    throw new BusinessRuleError("Only a quarantined document can be scanned again.", 409);
  }
  const bytes = await (await import("./storage")).getPrivateObject(doc.storageKey);
  const outcome = scanOutcome(await scanForMalware(bytes, doc.fileName));
  const updated = await prisma.businessDocument.update({
    where: { id },
    data: { storageStatus: outcome.storageStatus, quarantineReason: outcome.quarantineReason },
  });
  await logDocumentAccess(id, "owner", null, outcome.action);
  return updated;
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
