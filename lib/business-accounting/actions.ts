"use server";

import { Prisma, type ChecklistItemStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditAccountantAction, currentAccountantSessionSid } from "@/lib/accountant/auth";
import { revokeAccountantSessionRows } from "@/lib/accountant/session-store";
import {
  errorMessage,
  finish,
  formObject,
  requireOwner,
  requirePortal,
  safeReturnPath,
} from "./action-utils";
import { loadAccountantScope, scopeAllowsRecord } from "./access";
import { addRequestMessage, createAccountantInvitation, createAccountantRequest, revokeAccountantAccess, revokeAccountantSessions } from "./accountant-access";
import { FORMATION_CHECKLIST } from "./constants";
import { rescanBusinessDocument, uploadBusinessDocument } from "./documents";
import { documentRestorable } from "./file-access";
import { scanForMalware } from "./malware-scan";
import {
  assignBrandToEntity,
  createBrand,
  createLegalEntity,
  endBrandAssignment,
  seedDemonstrationData,
  updateLegalEntity,
  BusinessRuleError,
} from "./entities";
import { generateExportPackage, OWNER_PACKAGE_PERMISSIONS } from "./export-package";
import { confirmImport, createImportBatch, previewImport, type ColumnMapping } from "./imports";
import { parseAmount, parseStrictDate } from "./money";
import { createRegistration, parseApplicability, updateRegistration } from "./registrations";
import { encryptTotpSecret, generateTotpSecret, decryptTotpSecret } from "./totp";
import { consumeTotpCode } from "./totp-replay";
import { createTransaction, updateTransactionReview } from "./transactions";
import { DOCUMENT_CATEGORIES } from "./documents";
import type { DocumentCategory } from "@prisma/client";

function str(v: unknown, max = 500): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

async function run(path: string, success: string, fn: () => Promise<string | void>) {
  let message = success;
  try {
    const custom = await fn();
    if (typeof custom === "string") message = custom;
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    finish(path, "error", errorMessage(e));
  }
  finish(path, "ok", message);
}

async function ownerAudit(action: string, entityType: string, entityId?: string | null, metadata?: Prisma.InputJsonValue) {
  await prisma.accountantAuditLog.create({
    data: { actorType: "owner", actorOwner: true, action, entityType, entityId: entityId ?? null, metadata },
  });
}

// ─── Businesses ─────────────────────────────────────────────────────────────

export async function seedDemoAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Demonstration brands and expense categories are ready.", async () => {
    await seedDemonstrationData();
  });
}

export async function createEntityAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Business profile created with status Proposed.", async () => {
    const entity = await createLegalEntity(formObject(formData) as Parameters<typeof createLegalEntity>[0]);
    await ownerAudit("business.entity.create", "LegalEntity", entity.id);
  });
}

export async function updateEntityAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  const id = String(formData.get("id") ?? "");
  await run(path, "Business profile updated.", async () => {
    await updateLegalEntity(id, formObject(formData), { ownerConfirmed: formData.get("ownerConfirmed") === "on" });
    await ownerAudit("business.entity.update", "LegalEntity", id);
  });
}

export async function createBrandAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Brand created.", async () => {
    const brand = await createBrand(formObject(formData) as Parameters<typeof createBrand>[0]);
    const entityId = str(formData.get("legalEntityId"), 64);
    if (entityId) await assignBrandToEntity(brand.id, entityId);
  });
}

export async function assignBrandAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Brand assigned to the business entity.", async () => {
    await assignBrandToEntity(String(formData.get("brandId") ?? ""), String(formData.get("legalEntityId") ?? ""), str(formData.get("note")));
  });
}

export async function endAssignmentAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Brand assignment ended. Its history is preserved.", async () => {
    await endBrandAssignment(String(formData.get("assignmentId") ?? ""));
  });
}

export async function addOwnerAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Owner added.", async () => {
    const legalEntityId = String(formData.get("legalEntityId") ?? "");
    const name = str(formData.get("name"), 200);
    if (!name) throw new BusinessRuleError("Owner name is required.");
    const pct = str(formData.get("ownershipPercent"), 10);
    await prisma.businessOwner.create({
      data: {
        legalEntityId,
        name,
        role: str(formData.get("role"), 100),
        ownershipPercent: pct ? parseAmount(pct) : null,
        notes: str(formData.get("notes"), 1000),
      },
    });
    await prisma.businessProfileChange.create({ data: { legalEntityId, field: "ownerAdded", newValue: name } });
  });
}

export async function addAgentAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Registered agent saved.", async () => {
    const legalEntityId = String(formData.get("legalEntityId") ?? "");
    const name = str(formData.get("name"), 200);
    if (!name) throw new BusinessRuleError("Registered agent name is required.");
    await prisma.registeredAgent.updateMany({ where: { legalEntityId, isCurrent: true }, data: { isCurrent: false } });
    await prisma.registeredAgent.create({
      data: {
        legalEntityId,
        name,
        organization: str(formData.get("organization")),
        addressLine1: str(formData.get("addressLine1")),
        city: str(formData.get("city")),
        region: str(formData.get("region")),
        postalCode: str(formData.get("postalCode")),
      },
    });
    await prisma.businessProfileChange.create({ data: { legalEntityId, field: "registeredAgent", newValue: name } });
  });
}

export async function addAddressAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Business address saved.", async () => {
    const legalEntityId = String(formData.get("legalEntityId") ?? "");
    const addressLine1 = str(formData.get("addressLine1"));
    if (!addressLine1) throw new BusinessRuleError("Address line 1 is required.");
    const kind = str(formData.get("kind"), 40) ?? "MAILING";
    await prisma.businessAddress.updateMany({ where: { legalEntityId, kind, isCurrent: true }, data: { isCurrent: false } });
    await prisma.businessAddress.create({
      data: {
        legalEntityId,
        kind,
        addressLine1,
        addressLine2: str(formData.get("addressLine2")),
        city: str(formData.get("city")),
        region: str(formData.get("region")),
        postalCode: str(formData.get("postalCode")),
      },
    });
    await prisma.businessProfileChange.create({ data: { legalEntityId, field: "address", newValue: addressLine1 } });
  });
}

export async function updateTaxProfileAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/businesses");
  await run(path, "Tax profile saved.", async () => {
    const legalEntityId = String(formData.get("legalEntityId") ?? "");
    const verificationStatus = formData.get("verificationStatus") === "VERIFIED" && formData.get("ownerConfirmed") === "on" ? "VERIFIED" : "UNVERIFIED";
    await prisma.businessTaxProfile.upsert({
      where: { legalEntityId },
      create: {
        legalEntityId,
        taxClassification: str(formData.get("taxClassification")),
        verificationStatus,
        accountingMethodStatus: str(formData.get("accountingMethodStatus"), 60) ?? "UNDETERMINED",
        notes: str(formData.get("notes"), 2000),
        verifiedAt: verificationStatus === "VERIFIED" ? new Date() : null,
      },
      update: {
        taxClassification: str(formData.get("taxClassification")),
        verificationStatus,
        accountingMethodStatus: str(formData.get("accountingMethodStatus"), 60) ?? "UNDETERMINED",
        notes: str(formData.get("notes"), 2000),
        verifiedAt: verificationStatus === "VERIFIED" ? new Date() : null,
      },
    });
    await prisma.businessProfileChange.create({
      data: { legalEntityId, field: "taxProfile", newValue: `${str(formData.get("taxClassification")) ?? "unspecified"} (${verificationStatus})` },
    });
  });
}

export async function updateChecklistItemAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/registrations");
  await run(path, "Checklist item updated.", async () => {
    const id = String(formData.get("id") ?? "");
    const statusRaw = String(formData.get("status") ?? "NOT_STARTED");
    const status = (["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "BLOCKED"].includes(statusRaw) ? statusRaw : "NOT_STARTED") as ChecklistItemStatus;
    await prisma.formationChecklistItem.update({
      where: { id },
      data: {
        applicability: parseApplicability(formData.get("applicability")),
        status,
        jurisdiction: str(formData.get("jurisdiction"), 100),
        officialUrl: str(formData.get("officialUrl")),
        notes: str(formData.get("notes"), 2000),
        completedAt: status === "COMPLETED" ? new Date() : null,
      },
    });
  });
}

export async function addChecklistForBrandAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/registrations");
  await run(path, "Formation checklist created.", async () => {
    const legalEntityId = str(formData.get("legalEntityId"), 64);
    const brandId = str(formData.get("brandId"), 64);
    if (!legalEntityId && !brandId) throw new BusinessRuleError("Choose a business entity or brand.");
    const existing = await prisma.formationChecklistItem.count({ where: { legalEntityId, brandId } });
    if (existing > 0) return "A checklist already exists for this selection.";
    await prisma.formationChecklistItem.createMany({
      data: FORMATION_CHECKLIST.map((item, index) => ({
        legalEntityId,
        brandId,
        key: item.key,
        label: item.label,
        jurisdiction: str(formData.get("jurisdiction"), 100) ?? "New Jersey",
        sortOrder: index,
      })),
    });
  });
}

// ─── Registrations ──────────────────────────────────────────────────────────

export async function createRegistrationAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/registrations");
  await run(path, "Registration record created.", async () => {
    const row = await createRegistration(formObject(formData));
    await ownerAudit("business.registration.create", "BusinessRegistration", row.id);
  });
}

export async function updateRegistrationAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/registrations");
  const id = String(formData.get("id") ?? "");
  await run(path, "Registration updated.", async () => {
    const input = formObject(formData);
    if (formData.get("verified") !== "on") delete input.verified;
    else input.verified = true;
    await updateRegistration(id, input, { ownerConfirmed: formData.get("ownerConfirmed") === "on" });
    await ownerAudit("business.registration.update", "BusinessRegistration", id);
  });
}

// ─── Accounts, transactions, imports, assets, categories ─────────────────────

export async function createAccountAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/accounts");
  await run(path, "Financial account saved.", async () => {
    const nickname = str(formData.get("nickname"), 120);
    if (!nickname) throw new BusinessRuleError("Account nickname is required.");
    const identifier = str(formData.get("identifier"), 40);
    const masked = identifier ? `••••${identifier.replace(/\D/g, "").slice(-4) || identifier.slice(-4)}` : null;
    const types = ["BUSINESS_CHECKING", "BUSINESS_SAVINGS", "CREDIT_CARD", "PAYMENT_PROCESSOR", "LOAN", "OWNER_CONTRIBUTION", "HISTORICAL_PERSONAL"];
    const accountType = String(formData.get("accountType") ?? "");
    if (!types.includes(accountType)) throw new BusinessRuleError("Choose an account type.");
    const opening = str(formData.get("openingDate"), 20);
    await prisma.financialAccount.create({
      data: {
        nickname,
        institution: str(formData.get("institution")),
        accountType: accountType as Prisma.FinancialAccountCreateInput["accountType"],
        legalEntityId: str(formData.get("legalEntityId"), 64),
        brandId: str(formData.get("brandId"), 64),
        currency: (str(formData.get("currency"), 3) ?? "USD").toUpperCase(),
        maskedIdentifier: masked,
        openingDate: opening ? parseStrictDate(opening) : null,
        status: accountType === "HISTORICAL_PERSONAL" ? "HISTORICAL" : "ACTIVE",
        notes: str(formData.get("notes"), 2000),
      },
    });
  });
}

export async function reconcileAccountAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/accounts");
  await run(path, "Reconciliation recorded.", async () => {
    const id = String(formData.get("id") ?? "");
    const status = String(formData.get("status") ?? "ACTIVE");
    await prisma.financialAccount.update({
      where: { id },
      data: {
        lastReconciledAt: new Date(),
        reconciliationNotes: str(formData.get("reconciliationNotes"), 2000),
        status: (["ACTIVE", "CLOSED", "HISTORICAL"].includes(status) ? status : "ACTIVE") as Prisma.FinancialAccountUpdateInput["status"],
      },
    });
  });
}

export async function createTransactionAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/transactions");
  await run(path, "Transaction recorded.", async () => {
    const tx = await createTransaction(formObject(formData));
    await ownerAudit("accounting.transaction.create", "AccountingTransaction", tx.id);
  });
}

export async function reviewTransactionAction(formData: FormData) {
  const ctx = await requirePortal();
  const path = safeReturnPath(formData.get("returnTo"), ctx.kind === "owner" ? "/admin/accounting/transactions" : "/accountant/transactions");
  const id = String(formData.get("id") ?? "");
  await run(path, "Transaction review saved.", async () => {
    const tx = await prisma.accountingTransaction.findUnique({ where: { id } });
    if (!tx) throw new BusinessRuleError("Transaction not found.", 404);
    const scope = await loadAccountantScope(ctx);
    if (!scopeAllowsRecord(scope, tx)) throw new BusinessRuleError("Transaction is outside your access.", 403);
    if (ctx.kind === "accountant" && !ctx.permissions.canAddAccountingNotes) {
      throw new BusinessRuleError("Your account cannot add review notes. Use a request to ask the owner for a change.", 403);
    }
    if (ctx.kind === "accountant" && formData.get("categoryId") !== null && !ctx.permissions.canEditExpenseCategories && formData.has("categoryId")) {
      const requested = str(formData.get("categoryId"), 64);
      if (requested !== tx.categoryId) {
        await updateTransactionReview(id, {
          classificationQuestion: `Accountant recommends category change${requested ? ` to ${requested}` : ""}. ${str(formData.get("classificationQuestion"), 1000) ?? ""}`.trim(),
          reviewStatus: "QUESTION",
        });
        return "Recommendation recorded for the owner.";
      }
    }
    await updateTransactionReview(id, {
      reviewStatus: ctx.kind === "accountant" && !formData.get("reviewStatus") ? "QUESTION" : formData.get("reviewStatus"),
      reconciliationStatus: ctx.kind === "owner" ? formData.get("reconciliationStatus") : undefined,
      categoryId: ctx.kind === "owner" && formData.has("categoryId") ? formData.get("categoryId") : undefined,
      classificationQuestion: formData.has("classificationQuestion") ? formData.get("classificationQuestion") : undefined,
    });
    await auditAccountantAction({ ctx, action: "accounting.transaction.review", entityType: "AccountingTransaction", entityId: id });
  });
}

export async function uploadImportAction(formData: FormData) {
  await requireOwner();
  const file = formData.get("file");
  let target = "/admin/accounting/transactions";
  try {
    if (!(file instanceof File) || file.size === 0) throw new BusinessRuleError("Choose a file to import.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const batch = await createImportBatch({
      fileName: file.name,
      contentType: file.type,
      bytes,
      sourceType: String(formData.get("sourceType") ?? "CSV"),
      financialAccountId: str(formData.get("financialAccountId"), 64),
      legalEntityId: str(formData.get("legalEntityId"), 64),
      brandId: str(formData.get("brandId"), 64),
      ownershipContext: str(formData.get("ownershipContext"), 40),
    });
    target = `/admin/accounting/transactions/import/${batch.id}`;
  } catch (e) {
    finish(target, "error", errorMessage(e));
  }
  finish(target, "ok", "Source file uploaded and stored privately. Map the columns and preview the rows.");
}

export async function previewImportAction(formData: FormData) {
  await requireOwner();
  const id = String(formData.get("batchId") ?? "");
  const path = `/admin/accounting/transactions/import/${id}`;
  await run(path, "Preview ready. Review the rows before confirming.", async () => {
    const mapping: ColumnMapping = {
      date: String(formData.get("map_date") ?? ""),
      description: str(formData.get("map_description")) ?? undefined,
      amount: str(formData.get("map_amount")) ?? undefined,
      debit: str(formData.get("map_debit")) ?? undefined,
      credit: str(formData.get("map_credit")) ?? undefined,
      type: str(formData.get("map_type")) ?? undefined,
    };
    await previewImport(id, mapping);
  });
}

export async function confirmImportAction(formData: FormData) {
  await requireOwner();
  const id = String(formData.get("batchId") ?? "");
  const path = `/admin/accounting/transactions/import/${id}`;
  await run(path, "Import confirmed.", async () => {
    const result = await confirmImport(id, {
      brandId: str(formData.get("brandId"), 64),
      ownershipContext: str(formData.get("ownershipContext"), 40),
      legalEntityId: str(formData.get("legalEntityId"), 64),
      flagClassification: formData.get("flagClassification") === "on",
    });
    await ownerAudit("accounting.import.confirm", "TransactionImportBatch", id, result);
    return result.alreadyConfirmed
      ? "This import was already confirmed. No rows were added again."
      : `Imported ${result.imported} transactions. Skipped ${result.skippedDuplicates} duplicates.`;
  });
}

export async function createCategoryAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/expenses");
  await run(path, "Category saved.", async () => {
    const name = str(formData.get("name"), 120);
    if (!name) throw new BusinessRuleError("Category name is required.");
    const count = await prisma.expenseCategory.count();
    await prisma.expenseCategory.upsert({
      where: { name },
      update: { isActive: true },
      create: { name, sortOrder: count, description: "Bookkeeping label. It is not a tax deduction determination." },
    });
  });
}

export async function recommendCategoryAction(formData: FormData) {
  const ctx = await requirePortal();
  const path = safeReturnPath(formData.get("returnTo"), "/accountant/expenses");
  await run(path, "Recommendation saved for the owner.", async () => {
    if (ctx.kind === "accountant" && !ctx.permissions.canAddAccountingNotes) throw new BusinessRuleError("Not permitted.", 403);
    const id = String(formData.get("id") ?? "");
    await prisma.expenseCategory.update({
      where: { id },
      data: { accountantRecommendation: str(formData.get("recommendation"), 1000) },
    });
  });
}

export async function createAssetAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/assets");
  await run(path, "Asset recorded.", async () => {
    const name = str(formData.get("name"), 200);
    const assetType = str(formData.get("assetType"), 100);
    if (!name || !assetType) throw new BusinessRuleError("Asset name and type are required.");
    const price = str(formData.get("purchasePrice"), 40);
    const pct = str(formData.get("businessUsePercent"), 10);
    const proceeds = str(formData.get("disposalProceeds"), 40);
    const purchaseDate = str(formData.get("purchaseDate"), 20);
    const disposalDate = str(formData.get("disposalDate"), 20);
    if (pct && (Number(pct) < 0 || Number(pct) > 100)) throw new BusinessRuleError("Business-use percentage must be between 0 and 100.");
    const asset = await prisma.businessAsset.create({
      data: {
        name,
        assetType,
        purchaseDate: purchaseDate ? parseStrictDate(purchaseDate) : null,
        purchasePrice: price ? parseAmount(price) : null,
        vendor: str(formData.get("vendor")),
        brandId: str(formData.get("brandId"), 64),
        legalEntityId: str(formData.get("legalEntityId"), 64),
        manufacturer: str(formData.get("manufacturer")),
        model: str(formData.get("model")),
        serialNumber: str(formData.get("serialNumber")),
        businessUsePercent: pct ? parseAmount(pct) : null,
        condition: str(formData.get("condition")),
        disposalDate: disposalDate ? parseStrictDate(disposalDate) : null,
        disposalProceeds: proceeds ? parseAmount(proceeds) : null,
        categoryId: str(formData.get("categoryId"), 64),
        transactionId: str(formData.get("transactionId"), 64),
        notes: str(formData.get("notes"), 2000),
      },
    });
    await ownerAudit("accounting.asset.create", "BusinessAsset", asset.id);
  });
}

export async function updateAssetReviewAction(formData: FormData) {
  const ctx = await requirePortal();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/assets");
  await run(path, "Depreciation review status updated.", async () => {
    const id = String(formData.get("id") ?? "");
    const asset = await prisma.businessAsset.findUnique({ where: { id } });
    if (!asset) throw new BusinessRuleError("Asset not found.", 404);
    const scope = await loadAccountantScope(ctx);
    if (!scopeAllowsRecord(scope, asset)) throw new BusinessRuleError("Asset is outside your access.", 403);
    if (ctx.kind === "accountant" && !ctx.permissions.canAddAccountingNotes) {
      throw new BusinessRuleError("Your account cannot change depreciation review status.", 403);
    }
    const status = String(formData.get("depreciationReviewStatus") ?? "");
    if (!["NOT_REVIEWED", "AWAITING_ACCOUNTANT", "REVIEWED"].includes(status)) throw new BusinessRuleError("Unknown review status.");
    await prisma.businessAsset.update({
      where: { id },
      data: { depreciationReviewStatus: status as Prisma.BusinessAssetUpdateInput["depreciationReviewStatus"] },
    });
  });
}

// ─── Documents ──────────────────────────────────────────────────────────────

export async function uploadDocumentAction(formData: FormData) {
  const ctx = await requirePortal();
  const path = safeReturnPath(formData.get("returnTo"), ctx.kind === "owner" ? "/admin/accounting/documents" : "/accountant/documents");
  await run(path, "Document uploaded.", async () => {
    if (ctx.kind === "accountant") {
      const probe = await scanForMalware(Buffer.from("%PDF-1.4\n%%EOF\n"), "scanner-probe.pdf");
      if (probe.status === "unavailable") {
        throw new BusinessRuleError("Accountant uploads are disabled because malware scanning is unavailable. Ask the owner to upload the document.", 403);
      }
      if (!ctx.permissions.canUploadReceipts) {
        throw new BusinessRuleError("Your account cannot upload documents.", 403);
      }
    }
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new BusinessRuleError("Choose a file to upload.");
    const input = formObject(formData);
    if (ctx.kind === "accountant") {
      const scope = await loadAccountantScope(ctx);
      if (!scopeAllowsRecord(scope, { legalEntityId: str(input.legalEntityId, 64), brandId: str(input.brandId, 64) })) {
        throw new BusinessRuleError("The selected entity or brand is outside your access.", 403);
      }
      if (input.category === "PERSONAL_TAX") throw new BusinessRuleError("Personal tax documents can only be uploaded by the owner.", 403);
      if (input.versionOfDocumentId) throw new BusinessRuleError("Only the owner can replace document versions.", 403);
    }
    const versionOfDocumentId = str(input.versionOfDocumentId, 64);
    let category: unknown = input.category;
    if (versionOfDocumentId && !category) {
      const current = await prisma.businessDocument.findUnique({ where: { id: versionOfDocumentId }, select: { category: true } });
      category = current?.category;
    }
    const doc = await uploadBusinessDocument({
      ...input,
      category,
      fileName: file.name,
      contentType: file.type,
      bytes: Buffer.from(await file.arrayBuffer()),
      uploadedBy: ctx.kind === "owner" ? "owner" : `accountant:${ctx.accountantAccess.id}`,
      versionOfDocumentId: str(input.versionOfDocumentId, 64),
    });
    await auditAccountantAction({ ctx, action: "business.document.upload", entityType: "BusinessDocument", entityId: doc.id });
    if (doc.storageStatus === "REJECTED") {
      return `The file was rejected: ${doc.quarantineReason}`;
    }
    if (doc.storageStatus === "QUARANTINED") {
      return "Document uploaded and held in quarantine. It cannot be previewed, downloaded, or included in an export until a malware scan clears it.";
    }
    return "Document uploaded and cleared by the malware scan.";
  });
}

export async function updateDocumentAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/documents");
  await run(path, "Document updated.", async () => {
    const id = String(formData.get("id") ?? "");
    const action = String(formData.get("intent") ?? "update");
    const data: Prisma.BusinessDocumentUpdateInput = {};
    if (action === "archive") {
      data.storageStatus = "ARCHIVED";
      data.archivedAt = new Date();
    } else if (action === "release" || action === "rescan") {
      const rescanned = await rescanBusinessDocument(id);
      if (rescanned.storageStatus === "AVAILABLE") return "Malware scan cleared the document.";
      if (rescanned.storageStatus === "REJECTED") return `Malware scan rejected the document: ${rescanned.quarantineReason}`;
      return rescanned.quarantineReason ?? "The document remains quarantined.";
    } else if (action === "restore") {
      const current = await prisma.businessDocument.findUnique({
        where: { id },
        select: { quarantineReason: true, storageStatus: true, scanStatus: true, scannedSha256: true, sha256: true, storageKey: true },
      });
      if (!current) throw new BusinessRuleError("Document not found.", 404);
      if (current.storageStatus !== "ARCHIVED") {
        throw new BusinessRuleError("Only an archived document can be restored.", 409);
      }
      if (current.quarantineReason || !documentRestorable(current)) {
        throw new BusinessRuleError("A file that was not cleared by a malware scan cannot be restored. Upload a valid replacement.", 409);
      }
      const restored = await prisma.businessDocument.updateMany({
        where: { id, storageStatus: "ARCHIVED", storageKey: current.storageKey, scanStatus: "CLEAN", scannedSha256: current.sha256 },
        data: { storageStatus: "AVAILABLE", archivedAt: null },
      });
      if (restored.count !== 1) throw new BusinessRuleError("The document changed. Reload and try again.", 409);
      await ownerAudit("business.document.restore", "BusinessDocument", id);
      return "Document restored.";
    } else if (action === "share") {
      data.sharedWithAccountant = formData.get("sharedWithAccountant") === "on";
    } else {
      data.title = str(formData.get("title"), 200) ?? undefined;
      const category = String(formData.get("category") ?? "");
      if ((DOCUMENT_CATEGORIES as string[]).includes(category)) data.category = category as DocumentCategory;
      const review = String(formData.get("reviewStatus") ?? "");
      if (["NOT_REVIEWED", "IN_REVIEW", "REVIEWED", "NEEDS_CHANGES"].includes(review)) {
        data.reviewStatus = review as Prisma.BusinessDocumentUpdateInput["reviewStatus"];
      }
      data.retentionPolicy = str(formData.get("retentionPolicy"), 200);
      const expires = str(formData.get("expiresAt"), 20);
      data.expiresAt = expires ? parseStrictDate(expires) : null;
      const reminder = str(formData.get("renewalReminderAt"), 20);
      data.renewalReminderAt = reminder ? parseStrictDate(reminder) : null;
      data.restricted = formData.get("restricted") === "on" || category === "PERSONAL_TAX";
      const entityId = str(formData.get("legalEntityId"), 64);
      data.legalEntity = entityId ? { connect: { id: entityId } } : { disconnect: true };
      const brandId = str(formData.get("brandId"), 64);
      data.brand = brandId ? { connect: { id: brandId } } : { disconnect: true };
      const taxYear = str(formData.get("taxYear"), 4);
      data.taxYear = taxYear && /^\d{4}$/.test(taxYear) ? Number(taxYear) : null;
      const transactionId = str(formData.get("transactionId"), 64);
      data.transaction = transactionId ? { connect: { id: transactionId } } : { disconnect: true };
    }
    await prisma.businessDocument.update({ where: { id }, data });
    await ownerAudit(`business.document.${action}`, "BusinessDocument", id);
  });
}

// ─── Tax years and compliance ───────────────────────────────────────────────

export async function saveTaxYearAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/taxes");
  await run(path, "Tax year workspace saved.", async () => {
    const taxYear = Number(formData.get("taxYear"));
    if (!Number.isInteger(taxYear) || taxYear < 2000 || taxYear > 2100) throw new BusinessRuleError("Enter a tax year between 2000 and 2100.");
    const legalEntityId = str(formData.get("legalEntityId"), 64);
    const statusRaw = String(formData.get("status") ?? "NOT_STARTED");
    const statuses = ["NOT_STARTED", "COLLECTING_DOCUMENTS", "UNDER_REVIEW", "MISSING_INFORMATION", "READY_FOR_ACCOUNTANT", "ACCOUNTANT_COMPLETED", "FILED", "ARCHIVED"];
    const status = (statuses.includes(statusRaw) ? statusRaw : "NOT_STARTED") as Prisma.TaxYearWorkspaceCreateInput["status"];
    const filingConfirmation = str(formData.get("filingConfirmation"), 500);
    if (status === "FILED" && !filingConfirmation) {
      throw new BusinessRuleError("Filed status requires a supporting filing confirmation reference.");
    }
    const id = str(formData.get("id"), 64);
    const start = str(formData.get("periodStart"), 20);
    const end = str(formData.get("periodEnd"), 20);
    const data = {
      legalEntityId,
      taxYear,
      periodStart: start ? parseStrictDate(start) : new Date(Date.UTC(taxYear, 0, 1)),
      periodEnd: end ? parseStrictDate(end) : new Date(Date.UTC(taxYear, 11, 31)),
      accountingMethodStatus: str(formData.get("accountingMethodStatus"), 60) ?? "UNDETERMINED",
      status,
      filingConfirmation,
      accountantReportNotes: str(formData.get("accountantReportNotes"), 4000),
      notes: str(formData.get("notes"), 4000),
    };
    if (id) await prisma.taxYearWorkspace.update({ where: { id }, data });
    else await prisma.taxYearWorkspace.create({ data });
  });
}

export async function saveObligationAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/compliance");
  await run(path, "Compliance obligation saved.", async () => {
    const title = str(formData.get("title"), 200);
    const obligationType = str(formData.get("obligationType"), 100);
    if (!title || !obligationType) throw new BusinessRuleError("Title and obligation type are required.");
    const statusRaw = String(formData.get("status") ?? "OPEN");
    const status = (["OPEN", "IN_PROGRESS", "COMPLETED", "AWAITING_PROFESSIONAL_REVIEW", "NOT_APPLICABLE"].includes(statusRaw)
      ? statusRaw
      : "OPEN") as Prisma.ComplianceObligationCreateInput["status"];
    const due = str(formData.get("dueDate"), 20);
    const verified = str(formData.get("lastVerifiedAt"), 20);
    const reminder = str(formData.get("reminderDaysBefore"), 5);
    const recurrence = String(formData.get("recurrence") ?? "NONE");
    const data = {
      title,
      obligationType,
      legalEntityId: str(formData.get("legalEntityId"), 64),
      brandId: str(formData.get("brandId"), 64),
      jurisdiction: str(formData.get("jurisdiction"), 100),
      applicability: parseApplicability(formData.get("applicability")),
      officialReference: str(formData.get("officialReference")),
      dueDate: due ? parseStrictDate(due) : null,
      recurrence: ["NONE", "MONTHLY", "QUARTERLY", "ANNUAL"].includes(recurrence) ? recurrence : "NONE",
      assignedPerson: str(formData.get("assignedPerson")),
      status,
      evidenceDocumentId: str(formData.get("evidenceDocumentId"), 64),
      lastVerifiedAt: verified ? parseStrictDate(verified) : null,
      reminderDaysBefore: reminder && /^\d+$/.test(reminder) ? Number(reminder) : null,
      notes: str(formData.get("notes"), 2000),
      completedAt: status === "COMPLETED" ? new Date() : null,
    };
    const id = str(formData.get("id"), 64);
    if (id) await prisma.complianceObligation.update({ where: { id }, data });
    else {
      const row = await prisma.complianceObligation.create({ data });
      await ownerAudit("compliance.obligation.create", "ComplianceObligation", row.id);
    }
  });
}

export async function completeObligationAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/compliance");
  await run(path, "Obligation marked complete.", async () => {
    const id = String(formData.get("id") ?? "");
    const current = await prisma.complianceObligation.findUnique({ where: { id } });
    if (!current) throw new BusinessRuleError("Obligation not found.", 404);
    await prisma.complianceObligation.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date() } });
    if (current.dueDate && current.recurrence !== "NONE") {
      const next = new Date(current.dueDate);
      if (current.recurrence === "MONTHLY") next.setUTCMonth(next.getUTCMonth() + 1);
      if (current.recurrence === "QUARTERLY") next.setUTCMonth(next.getUTCMonth() + 3);
      if (current.recurrence === "ANNUAL") next.setUTCFullYear(next.getUTCFullYear() + 1);
      await prisma.complianceObligation.create({
        data: {
          title: current.title,
          obligationType: current.obligationType,
          legalEntityId: current.legalEntityId,
          brandId: current.brandId,
          jurisdiction: current.jurisdiction,
          applicability: current.applicability,
          officialReference: current.officialReference,
          dueDate: next,
          recurrence: current.recurrence,
          assignedPerson: current.assignedPerson,
          status: "OPEN",
          reminderDaysBefore: current.reminderDaysBefore,
          notes: current.notes,
        },
      });
    }
  });
}

// ─── Accountant access, requests, MFA, exports ──────────────────────────────

export async function inviteAccountantAction(formData: FormData) {
  await requireOwner();
  const path = "/admin/accounting/accountant";
  let link = "";
  try {
    const { token } = await createAccountantInvitation({
      email: formData.get("email"),
      legalEntityIds: formData.getAll("legalEntityIds"),
      brandIds: formData.getAll("brandIds"),
      expiresInDays: formData.get("expiresInDays"),
    });
    link = `/accountant/invite/${token}`;
  } catch (e) {
    finish(path, "error", errorMessage(e));
  }
  finish(`${path}?invite=${encodeURIComponent(link)}`, "ok", "Invitation created. Copy the link and share it with the accountant yourself. No email was sent.");
}

export async function revokeAccountantAction(formData: FormData) {
  await requireOwner();
  await run("/admin/accounting/accountant", "Accountant access revoked and active sessions ended.", async () => {
    await revokeAccountantAccess(String(formData.get("id") ?? ""));
  });
}

export async function endAccountantSessionsAction(formData: FormData) {
  await requireOwner();
  await run("/admin/accounting/accountant", "Active sessions for this accountant were ended.", async () => {
    await revokeAccountantSessions(String(formData.get("id") ?? ""));
  });
}

export async function updateGrantsAction(formData: FormData) {
  await requireOwner();
  await run("/admin/accounting/accountant", "Accountant access scope updated.", async () => {
    const id = String(formData.get("id") ?? "");
    const entityIds = formData.getAll("legalEntityIds").map(String).filter(Boolean);
    const brandIds = formData.getAll("brandIds").map(String).filter(Boolean);
    const includeUnassigned = formData.get("includeUnassigned") === "on";
    const expires = str(formData.get("accessExpiresAt"), 20);
    await prisma.$transaction(async (tx) => {
      await tx.accountantEntityGrant.deleteMany({ where: { accountantAccessId: id } });
      const grants = [
        ...entityIds.map((legalEntityId) => ({ accountantAccessId: id, legalEntityId, includeUnassigned })),
        ...brandIds.map((brandId) => ({ accountantAccessId: id, brandId, includeUnassigned })),
      ];
      if (grants.length === 0 && includeUnassigned) grants.push({ accountantAccessId: id, includeUnassigned: true } as never);
      if (grants.length) await tx.accountantEntityGrant.createMany({ data: grants });
      const permissions = await tx.accountantPermission.findUnique({ where: { accountantAccessId: id } });
      const flags = [
        "canViewInvoices",
        "canViewPayments",
        "canViewExpenses",
        "canViewTransactions",
        "canUploadReceipts",
        "canExportReports",
        "canDownloadDocuments",
        "canAddAccountingNotes",
        "canViewProjectFinancials",
        "canEditExpenseCategories",
        "canCreateExpenses",
        "canEditExpenses",
      ] as const;
      const permData: Record<string, boolean> = {};
      for (const flag of flags) permData[flag] = formData.get(flag) === "on";
      if (permissions) await tx.accountantPermission.update({ where: { accountantAccessId: id }, data: permData });
      await tx.accountantAccess.update({
        where: { id },
        data: { accessExpiresAt: expires ? parseStrictDate(expires) : null },
      });
    });
    await ownerAudit("accountant.access.update", "AccountantAccess", id);
  });
}

export async function createRequestAction(formData: FormData) {
  const ctx = await requirePortal();
  const path = safeReturnPath(formData.get("returnTo"), ctx.kind === "owner" ? "/admin/accounting/accountant" : "/accountant/requests");
  await run(path, "Request created.", async () => {
    const input = formObject(formData);
    if (ctx.kind === "accountant") {
      const scope = await loadAccountantScope(ctx);
      if (!scopeAllowsRecord(scope, { legalEntityId: str(input.legalEntityId, 64), brandId: str(input.brandId, 64) })) {
        throw new BusinessRuleError("The selected entity or brand is outside your access.", 403);
      }
    }
    const request = await createAccountantRequest(input, {
      type: ctx.kind,
      accountantId: ctx.kind === "accountant" ? ctx.accountantAccess.id : null,
    });
    await auditAccountantAction({ ctx, action: "accountant.request.create", entityType: "AccountantRequest", entityId: request.id });
  });
}

export async function requestMessageAction(formData: FormData) {
  const ctx = await requirePortal();
  const path = safeReturnPath(formData.get("returnTo"), ctx.kind === "owner" ? "/admin/accounting/accountant" : "/accountant/requests");
  await run(path, "Request updated.", async () => {
    const id = String(formData.get("id") ?? "");
    const request = await prisma.accountantRequest.findUnique({ where: { id } });
    if (!request) throw new BusinessRuleError("Request not found.", 404);
    const scope = await loadAccountantScope(ctx);
    if (!scopeAllowsRecord(scope, request)) throw new BusinessRuleError("Request is outside your access.", 403);
    if (ctx.kind === "accountant" && request.accountantAccessId && request.accountantAccessId !== ctx.accountantAccess.id && !scope.hasGrants) {
      throw new BusinessRuleError("Request is outside your access.", 403);
    }
    await addRequestMessage(
      id,
      String(formData.get("body") ?? ""),
      { type: ctx.kind, accountantId: ctx.kind === "accountant" ? ctx.accountantAccess.id : null },
      str(formData.get("status"), 40),
      str(formData.get("resolution"), 4000)
    );
    await auditAccountantAction({ ctx, action: "accountant.request.update", entityType: "AccountantRequest", entityId: id });
  });
}

export async function startTotpAction(formData: FormData) {
  const ctx = await requirePortal();
  void formData;
  if (ctx.kind !== "accountant") finish("/accountant/settings", "error", "Multi-factor setup is available for accountant accounts.");
  const current = await prisma.accountantAccess.findUnique({ where: { id: ctx.accountantAccess.id }, select: { totpEnabled: true } });
  if (current?.totpEnabled) {
    finish("/accountant/settings", "error", "Multi-factor authentication is already enabled. Disable it with a current authenticator code before setting it up again.");
  }
  const secret = generateTotpSecret();
  await prisma.accountantAccess.update({
    where: { id: ctx.accountantAccess.id },
    data: { totpSecret: encryptTotpSecret(secret), totpEnabled: false },
  });
  finish("/accountant/settings", "ok", "Add the key to your authenticator app, then enter a code to enable it.");
}

export async function confirmTotpAction(formData: FormData) {
  const ctx = await requirePortal();
  if (ctx.kind !== "accountant") finish("/accountant/settings", "error", "Multi-factor setup is available for accountant accounts.");
  await run("/accountant/settings", "Multi-factor authentication enabled.", async () => {
    const secret = decryptTotpSecret(ctx.accountantAccess.totpSecret);
    if (!secret || !(await consumeTotpCode(ctx.accountantAccess.id, secret, String(formData.get("code") ?? "")))) throw new BusinessRuleError("The code did not match. Try again.");
    await prisma.accountantAccess.update({
      where: { id: ctx.accountantAccess.id },
      data: { totpEnabled: true },
    });
    await revokeAccountantSessionRows(ctx.accountantAccess.id, await currentAccountantSessionSid());
  });
}

export async function disableTotpAction(formData: FormData) {
  const ctx = await requirePortal();
  if (ctx.kind !== "accountant") finish("/accountant/settings", "error", "Multi-factor setup is available for accountant accounts.");
  await run("/accountant/settings", "Multi-factor authentication disabled.", async () => {
    const secret = decryptTotpSecret(ctx.accountantAccess.totpSecret);
    if (ctx.accountantAccess.totpEnabled && (!secret || !(await consumeTotpCode(ctx.accountantAccess.id, secret, String(formData.get("code") ?? ""))))) {
      throw new BusinessRuleError("Enter a current authenticator code to disable multi-factor authentication.");
    }
    await prisma.accountantAccess.update({
      where: { id: ctx.accountantAccess.id },
      data: { totpEnabled: false, totpSecret: null },
    });
    await revokeAccountantSessionRows(ctx.accountantAccess.id, await currentAccountantSessionSid());
  });
}

export async function generatePackageAction(formData: FormData) {
  const ctx = await requirePortal();
  const path = safeReturnPath(formData.get("returnTo"), ctx.kind === "owner" ? "/admin/accounting/reports" : "/accountant/reports");
  if (ctx.kind === "accountant" && !ctx.permissions.canExportReports) finish(path, "error", "Your account cannot export reports.");
  let packageId = "";
  try {
    const scope = await loadAccountantScope(ctx);
    const taxYearRaw = str(formData.get("taxYear"), 4);
    const start = str(formData.get("periodStart"), 20);
    const end = str(formData.get("periodEnd"), 20);
    const categories = formData
      .getAll("categories")
      .map(String)
      .filter((c): c is DocumentCategory => (DOCUMENT_CATEGORIES as string[]).includes(c));
    const result = await generateExportPackage(
      {
        legalEntityId: str(formData.get("legalEntityId"), 64),
        brandId: str(formData.get("brandId"), 64),
        taxYear: taxYearRaw && /^\d{4}$/.test(taxYearRaw) ? Number(taxYearRaw) : null,
        periodStart: start ? parseStrictDate(start) : null,
        periodEnd: end ? new Date(parseStrictDate(end).getTime() + 24 * 60 * 60 * 1000 - 1) : null,
        categories,
        includeDocuments: formData.get("includeDocuments") === "on",
      },
      scope,
      { generatedBy: ctx.kind, accountantId: ctx.kind === "accountant" ? ctx.accountantAccess.id : null },
      ctx.kind === "accountant"
        ? {
            canViewTransactions: ctx.permissions.canViewTransactions,
            canViewInvoices: ctx.permissions.canViewInvoices,
            canViewPayments: ctx.permissions.canViewPayments,
            canViewExpenses: ctx.permissions.canViewExpenses,
            canDownloadDocuments: ctx.permissions.canDownloadDocuments,
          }
        : OWNER_PACKAGE_PERMISSIONS
    );
    packageId = result.record.id;
    await auditAccountantAction({ ctx, action: "accounting.export.package", entityType: "AccountingExportPackage", entityId: packageId });
  } catch (e) {
    finish(path, "error", errorMessage(e));
  }
  const [base] = path.split("?");
  finish(`${base}?package=${packageId}`, "ok", "Accountant package generated. Download it from the private link below. It was not emailed.");
}

export async function assignLegacyRecordAction(formData: FormData) {
  await requireOwner();
  const path = safeReturnPath(formData.get("returnTo"), "/admin/accounting/invoices");
  await run(path, "Assignment saved.", async () => {
    const kind = String(formData.get("kind") ?? "");
    const id = String(formData.get("id") ?? "");
    const data = {
      legalEntityId: str(formData.get("legalEntityId"), 64),
      businessBrandId: str(formData.get("brandId"), 64),
      ownershipContext: str(formData.get("ownershipContext"), 40),
    };
    if (kind === "invoice") await prisma.studioInvoice.update({ where: { id }, data });
    else if (kind === "payment") await prisma.studioPayment.update({ where: { id }, data });
    else if (kind === "expense") await prisma.studioExpense.update({ where: { id }, data });
    else throw new BusinessRuleError("Unknown record type.");
    await ownerAudit("accounting.legacy.assign", kind, id, data);
  });
}
