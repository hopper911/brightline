import type { DocumentCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AccountantScope } from "./access";
import { scopeAllowsRecord, scopeWhere } from "./access";
import { DOCUMENT_CATEGORY_LABELS } from "./constants";
import { BusinessRuleError } from "./entities";
import { validateUpload } from "./file-validation";
import { parseStrictDate } from "./money";
import { buildBusinessDocumentKey, putPrivateObject, sha256 } from "./storage";

export const DOCUMENT_CATEGORIES = Object.keys(DOCUMENT_CATEGORY_LABELS) as DocumentCategory[];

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
  const storageKey = buildBusinessDocumentKey(validation.safeName, validation.ok ? "documents" : "quarantine");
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
    return prisma.$transaction(async (tx) => {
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
          storageStatus: validation.ok ? "AVAILABLE" : "REJECTED",
          quarantineReason: validation.ok ? null : validation.reason,
          uploadedBy: input.uploadedBy ?? "owner",
        },
      });
    });
  }

  return prisma.businessDocument.create({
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
      storageStatus: validation.ok ? "AVAILABLE" : "REJECTED",
      quarantineReason: validation.ok ? null : validation.reason,
      restricted,
      sharedWithAccountant: false,
      expiresAt: expiresRaw ? parseStrictDate(expiresRaw) : null,
      retentionPolicy: text(input.retentionPolicy, 200),
      uploadedBy: input.uploadedBy ?? "owner",
    },
  });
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
