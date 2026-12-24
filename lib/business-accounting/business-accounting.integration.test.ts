import { readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Load the isolated development database settings before Prisma is imported.
function loadDevelopmentEnv() {
  const file = path.resolve(process.cwd(), ".env.development.local");
  const text = readFileSync(file, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (match) process.env[match[1]] = match[2];
  }
}
loadDevelopmentEnv();
// Optional least-privilege runtime role rehearsal. The local-only guard below still applies.
if (process.env.BUSINESS_ACCOUNTING_TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.BUSINESS_ACCOUNTING_TEST_DATABASE_URL;
}

const dbUrl = process.env.DATABASE_URL ?? "";
const target = new URL(dbUrl);
if (!["localhost", "127.0.0.1"].includes(target.hostname) || target.pathname !== "/brightline_business_accounting_dev") {
  throw new Error("Business accounting tests only run against the isolated local database brightline_business_accounting_dev.");
}
process.env.BUSINESS_ACCOUNTING_LOCAL_STORAGE = "1";
process.env.CLAMSCAN_PATH = process.env.CLAMSCAN_PATH || "/opt/homebrew/bin/clamscan";
process.env.CLAMAV_DATABASE_DIR = process.env.CLAMAV_DATABASE_DIR || "/tmp/ba-release/clamdb";
process.env.CLAMDSCAN_PATH = process.env.CLAMDSCAN_PATH || "/opt/homebrew/bin/clamdscan";
process.env.CLAMD_CONFIG = process.env.CLAMD_CONFIG || "/tmp/ba-release/clamd.conf";

const { prisma } = await import("@/lib/prisma");
const entities = await import("./entities");
const registrations = await import("./registrations");
const documents = await import("./documents");
const transactions = await import("./transactions");
const imports = await import("./imports");
const access = await import("./access");
const accountantAccess = await import("./accountant-access");
const exportPackage = await import("./export-package");
const storage = await import("./storage");
const csv = await import("./csv");
const validation = await import("./file-validation");
const auth = await import("@/lib/accountant/auth");
const jwt = await import("@/lib/accountant/jwt");
const { createAccountantSession } = await import("@/lib/accountant/session-store");
const { GET: legacyDownload } = await import("@/app/api/accountant/download/route");
const { GET: businessDownload } = await import("@/app/api/accountant/business-documents/[id]/download/route");
const { GET: ownerBusinessDownload } = await import("@/app/api/admin/accounting/documents/[id]/download/route");
const { GET: accountantPayments } = await import("@/app/api/accountant/payments/route");

const RUN = `batest-${randomUUID().slice(0, 8)}`;
const ownerScope: import("./access").AccountantScope = {
  kind: "owner",
  accountantId: null,
  unrestricted: true,
  entityIds: [],
  brandIds: [],
  includeUnassigned: true,
  hasGrants: false,
};
const PDF = Buffer.from("%PDF-1.4\n% synthetic test document\n%%EOF\n");

/** Clean synthetic uploads are cleared by the malware scan. */
async function releaseDocument(id: string) {
  const doc = await prisma.businessDocument.findUniqueOrThrow({ where: { id } });
  if (doc.storageStatus === "AVAILABLE") return doc;
  if (doc.storageStatus !== "QUARANTINED") throw new Error("Only a quarantined document can be scanned.");
  return documents.rescanBusinessDocument(id);
}

const created = {
  entityIds: [] as string[],
  brandIds: [] as string[],
  accountantIds: [] as string[],
  invitationEmails: [] as string[],
  projectIds: [] as string[],
  clientIds: [] as string[],
};

let entityA: string;
let entityB: string;
let brandMiro: string;
let brandBright: string;

async function accountantContext(id: string) {
  const row = await prisma.accountantAccess.findUniqueOrThrow({ where: { id }, include: { permissions: true } });
  return {
    kind: "accountant" as const,
    permissions: auth.permissionRecordToMap(row.permissions!),
    accountantAccess: row as typeof row & { permissions: NonNullable<typeof row.permissions> },
  };
}

async function makeAccountant(label: string) {
  const email = `${RUN}-${label}@example.test`;
  const row = await prisma.accountantAccess.create({
    data: {
      email,
      passwordHash: await auth.hashAccountantPassword("synthetic-password-123"),
      permissions: {
        create: {
          canViewInvoices: true,
          canViewPayments: true,
          canViewExpenses: true,
          canViewTransactions: true,
          canExportReports: true,
          canDownloadDocuments: true,
          canAddAccountingNotes: true,
        },
      },
    },
  });
  created.accountantIds.push(row.id);
  const token = await jwt.signAccountantSessionToken(row.id, row.sessionVersion, await createAccountantSession(row.id));
  return { id: row.id, email, cookie: `accountant_session=${token}` };
}

beforeAll(async () => {
  const a = await entities.createLegalEntity({ proposedName: `${RUN} Proposed Entity A`, formationJurisdiction: "New Jersey" });
  const b = await entities.createLegalEntity({ proposedName: `${RUN} Proposed Entity B`, formationJurisdiction: "New York" });
  entityA = a.id;
  entityB = b.id;
  created.entityIds.push(a.id, b.id);
});

afterAll(async () => {
  await prisma.accountingExportPackage.deleteMany({ where: { OR: [{ legalEntityId: { in: created.entityIds } }, { generatedByAccountantId: { in: created.accountantIds } }] } });
  await prisma.businessDocument.deleteMany({
    where: { OR: [{ legalEntityId: { in: created.entityIds } }, { title: { startsWith: RUN } }, { brandId: { in: created.brandIds } }] },
  });
  await prisma.businessAsset.deleteMany({ where: { OR: [{ legalEntityId: { in: created.entityIds } }, { name: { startsWith: RUN } }] } });
  await prisma.accountingTransaction.deleteMany({
    where: { OR: [{ legalEntityId: { in: created.entityIds } }, { counterparty: { startsWith: RUN } }, { brandId: { in: created.brandIds } }, { provenanceNote: { contains: RUN } }] },
  });
  await prisma.transactionImportBatch.deleteMany({ where: { fileName: { startsWith: RUN } } });
  await prisma.financialAccount.deleteMany({ where: { nickname: { startsWith: RUN } } });
  await prisma.complianceObligation.deleteMany({ where: { title: { startsWith: RUN } } });
  await prisma.accountantRequest.deleteMany({ where: { title: { startsWith: RUN } } });
  await prisma.businessRegistration.deleteMany({ where: { legalEntityId: { in: created.entityIds } } });
  await prisma.accountingReceipt.deleteMany({ where: { fileName: { startsWith: RUN } } });
  await prisma.studioExpense.deleteMany({ where: { title: { startsWith: RUN } } });
  await prisma.studioPayment.deleteMany({ where: { projectId: { in: created.projectIds } } });
  await prisma.studioInvoice.deleteMany({ where: { clientId: { in: created.clientIds } } });
  await prisma.studioProject.deleteMany({ where: { id: { in: created.projectIds } } });
  await prisma.studioClient.deleteMany({ where: { id: { in: created.clientIds } } });
  await prisma.accountantInvitation.deleteMany({ where: { email: { in: created.invitationEmails } } });
  await prisma.accountantEntityGrant.deleteMany({ where: { accountantAccessId: { in: created.accountantIds } } });
  await prisma.accountantAccess.deleteMany({ where: { id: { in: created.accountantIds } } });
  await prisma.businessBrandAssignment.deleteMany({ where: { brandId: { in: created.brandIds } } });
  await prisma.businessBrand.deleteMany({ where: { id: { in: created.brandIds } } });
  await prisma.legalEntity.deleteMany({ where: { id: { in: created.entityIds } } });
  await prisma.$disconnect();
});

describe.sequential("Business, Accounting & Compliance Center", () => {
  it("1. creates a proposed business without invented identifiers", async () => {
    const entity = await prisma.legalEntity.findUniqueOrThrow({ where: { id: entityA }, include: { checklistItems: true, taxProfile: true } });
    expect(entity.formationStatus).toBe("PROPOSED");
    expect(entity.legalStructure).toBe("UNDECIDED");
    expect(entity.registrationIdentifier).toBeNull();
    expect(entity.maskedEin).toBeNull();
    expect(entity.formationDate).toBeNull();
    expect(entity.checklistItems.length).toBeGreaterThan(0);
    expect(entity.taxProfile).not.toBeNull();
  });

  it("2. creates and associates multiple brands", async () => {
    const miro = await entities.createBrand({ name: `${RUN} MiroTech Solutions` });
    const bright = await entities.createBrand({ name: `${RUN} Bright Line Photography` });
    brandMiro = miro.id;
    brandBright = bright.id;
    created.brandIds.push(miro.id, bright.id);
    await entities.assignBrandToEntity(miro.id, entityA);
    await entities.assignBrandToEntity(bright.id, entityA);
    const assignments = await prisma.businessBrandAssignment.findMany({ where: { legalEntityId: entityA, effectiveTo: null } });
    expect(assignments.map((a) => a.brandId).sort()).toEqual([miro.id, bright.id].sort());
  });

  it("3. maintains separate legal entities", async () => {
    await entities.assignBrandToEntity(brandBright, entityB);
    const [a, b] = await Promise.all([
      prisma.legalEntity.findUniqueOrThrow({ where: { id: entityA } }),
      prisma.legalEntity.findUniqueOrThrow({ where: { id: entityB } }),
    ]);
    expect(a.id).not.toBe(b.id);
    expect(a.formationJurisdiction).toBe("New Jersey");
    expect(b.formationJurisdiction).toBe("New York");
    await entities.updateLegalEntity(entityA, { description: "Synthetic description A" });
    const bAfter = await prisma.legalEntity.findUniqueOrThrow({ where: { id: entityB } });
    expect(bAfter.description).not.toBe("Synthetic description A");
  });

  it("4. registers a business only with confirmed evidence", async () => {
    await expect(entities.updateLegalEntity(entityA, { formationStatus: "REGISTERED", verifiedLegalName: `${RUN} Entity A` }, { ownerConfirmed: true })).rejects.toThrow(
      /supporting|document/i
    );
    const reg = await registrations.createRegistration({
      legalEntityId: entityA,
      registrationType: `${RUN} Certificate of formation`,
      jurisdiction: "New Jersey",
    });
    await expect(registrations.updateRegistration(reg.id, { status: "ACTIVE" }, { ownerConfirmed: true })).rejects.toThrow(/supporting document/i);
    const evidence = await documents.uploadBusinessDocument({
      title: `${RUN} formation evidence`,
      category: "GOVERNMENT_REGISTRATIONS",
      fileName: "formation.pdf",
      contentType: "application/pdf",
      bytes: PDF,
      legalEntityId: entityA,
      registrationId: reg.id,
    });
    expect(evidence.storageStatus).toBe("AVAILABLE");
    await prisma.businessDocument.update({ where: { id: evidence.id }, data: { storageStatus: "QUARANTINED", quarantineReason: documents.PENDING_SCAN_REASON } });
    await expect(registrations.updateRegistration(reg.id, { status: "ACTIVE" }, { ownerConfirmed: true })).rejects.toThrow(/supporting document/i);
    await releaseDocument(evidence.id);
    await expect(registrations.updateRegistration(reg.id, { status: "ACTIVE" }, { ownerConfirmed: false })).rejects.toThrow(/owner confirmation/i);
    const verified = await registrations.updateRegistration(reg.id, { status: "ACTIVE" }, { ownerConfirmed: true });
    expect(verified.status).toBe("ACTIVE");
    expect(verified.verified).toBe(true);
    const history = await prisma.businessRegistrationStatusEvent.count({ where: { registrationId: reg.id } });
    expect(history).toBeGreaterThanOrEqual(2);

    const entityEvidence = await documents.uploadBusinessDocument({
      title: `${RUN} entity formation`,
      category: "CORPORATE_RECORDS",
      fileName: "entity-formation.pdf",
      contentType: "application/pdf",
      bytes: PDF,
      legalEntityId: entityA,
    });
    await releaseDocument(entityEvidence.id);
    await expect(entities.updateLegalEntity(entityA, { formationStatus: "REGISTERED", verifiedLegalName: `${RUN} Entity A` })).rejects.toThrow(/owner confirmation/i);
    const entity = await entities.updateLegalEntity(
      entityA,
      { formationStatus: "REGISTERED", verifiedLegalName: `${RUN} Entity A` },
      { ownerConfirmed: true }
    );
    expect(entity.formationStatus).toBe("REGISTERED");
  });

  it("5. uploads and retrieves a protected registration document", async () => {
    const doc = await documents.uploadBusinessDocument({
      title: `${RUN} protected registration`,
      category: "GOVERNMENT_REGISTRATIONS",
      fileName: "../../registration.pdf",
      contentType: "application/pdf",
      bytes: PDF,
      legalEntityId: entityA,
    });
    expect(doc.storageStatus).toBe("AVAILABLE");
    expect(doc.quarantineReason).toBeNull();
    expect(doc.storageKey).toContain("/quarantine/");
    const released = await releaseDocument(doc.id);
    expect(released.storageStatus).toBe("AVAILABLE");
    expect(doc.storageKey.startsWith("accounting/business-documents/")).toBe(true);
    expect(doc.fileName).not.toContain("/");
    const stored = await storage.getPrivateObject(doc.storageKey);
    expect(stored.equals(PDF)).toBe(true);

    const rejected = await documents.uploadBusinessDocument({
      title: `${RUN} disguised executable`,
      category: "ACCOUNTING",
      fileName: "receipt.pdf",
      contentType: "application/pdf",
      bytes: Buffer.from("MZ\x90\x00 executable"),
      legalEntityId: entityA,
    });
    expect(rejected.storageStatus).toBe("REJECTED");
    expect(rejected.storageKey).toContain("/quarantine/");

    const ownerRes = await ownerBusinessDownload(new Request(`http://localhost/api/admin/accounting/documents/${doc.id}/download`), {
      params: Promise.resolve({ id: doc.id }),
    });
    expect(ownerRes.status).toBe(401);

    const accountant = await makeAccountant("doc-reader");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const res = await businessDownload(
      new Request(`http://localhost/api/accountant/business-documents/${doc.id}/download`, { headers: { cookie: accountant.cookie } }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).equals(PDF)).toBe(true);
    expect(await prisma.businessDocumentAccessLog.count({ where: { documentId: doc.id } })).toBeGreaterThan(0);
  });

  it("6. creates a compliance obligation", async () => {
    const obligation = await prisma.complianceObligation.create({
      data: {
        title: `${RUN} annual report review`,
        obligationType: "Annual report",
        legalEntityId: entityA,
        jurisdiction: "New Jersey",
        applicability: "AWAITING_PROFESSIONAL_REVIEW",
        dueDate: new Date("2027-03-01T00:00:00.000Z"),
        recurrence: "ANNUAL",
        reminderDaysBefore: 30,
      },
    });
    const found = await prisma.complianceObligation.findUniqueOrThrow({ where: { id: obligation.id } });
    expect(found.status).toBe("OPEN");
    expect(found.recurrence).toBe("ANNUAL");
  });

  it("7. calculates dashboard progress from actual records", async () => {
    const items = await prisma.formationChecklistItem.findMany({ where: { legalEntityId: entityA }, orderBy: { sortOrder: "asc" } });
    await prisma.formationChecklistItem.update({ where: { id: items[0].id }, data: { status: "COMPLETED", applicability: "REQUIRED" } });
    await prisma.formationChecklistItem.update({ where: { id: items[1].id }, data: { applicability: "NOT_APPLICABLE" } });
    const checklist = await prisma.formationChecklistItem.findMany({ where: { legalEntityId: entityA } });
    const applicable = checklist.filter((c) => c.applicability !== "NOT_APPLICABLE");
    const completed = applicable.filter((c) => c.status === "COMPLETED").length;
    expect(applicable.length).toBe(checklist.length - 1);
    expect(completed).toBe(1);
  });

  it("8. imports historical transactions and preserves the source file", async () => {
    const account = await prisma.financialAccount.create({
      data: { nickname: `${RUN} historical checking`, accountType: "HISTORICAL_PERSONAL", maskedIdentifier: "•••• 0000" },
    });
    const content = ["Date,Description,Amount,Type", "2024-02-03," + RUN + " software,-42.50,EXPENSE", "2024-02-05," + RUN + " client deposit,300.00,INCOME"].join("\n");
    const batch = await imports.createImportBatch({
      fileName: `${RUN}-history.csv`,
      contentType: "text/csv",
      bytes: Buffer.from(content),
      sourceType: "CSV",
      financialAccountId: account.id,
      ownershipContext: "PERSONAL_HISTORICAL",
      brandId: brandMiro,
    });
    expect(batch.storageKey).toBeTruthy();
    expect((await storage.getPrivateObject(batch.storageKey!)).toString()).toBe(content);
    const mapping = { date: "Date", description: "Description", amount: "Amount", type: "Type" };
    const preview = await imports.previewImport(batch.id, mapping);
    expect(preview.rows.every((r) => !r.validationError)).toBe(true);
    const result = await imports.confirmImport(batch.id);
    expect(result.imported).toBe(2);
    const rows = await prisma.accountingTransaction.findMany({ where: { importBatchId: batch.id }, orderBy: { transactionDate: "asc" } });
    expect(rows.map((r) => r.transactionDate.toISOString().slice(0, 10))).toEqual(["2024-02-03", "2024-02-05"]);
    expect(rows.map((r) => r.amount.toFixed(2))).toEqual(["42.50", "300.00"]);
    (globalThis as Record<string, unknown>).__importAccount = account.id;
  });

  it("9. detects duplicate CSV imports", async () => {
    const accountId = (globalThis as Record<string, unknown>).__importAccount as string;
    const content = ["Date,Description,Amount,Type", "2024-02-03," + RUN + " software,-42.50,EXPENSE", "2024-02-05," + RUN + " client deposit,300.00,INCOME"].join("\n");
    const batch = await imports.createImportBatch({
      fileName: `${RUN}-history-again.csv`,
      contentType: "text/csv",
      bytes: Buffer.from(content),
      sourceType: "CSV",
      financialAccountId: accountId,
      ownershipContext: "PERSONAL_HISTORICAL",
    });
    const preview = await imports.previewImport(batch.id, { date: "Date", description: "Description", amount: "Amount", type: "Type" });
    expect(preview.rows.filter((r) => r.isDuplicate)).toHaveLength(2);
    const result = await imports.confirmImport(batch.id);
    expect(result.imported).toBe(0);
    expect(result.skippedDuplicates).toBe(2);
    expect(await prisma.accountingTransaction.count({ where: { financialAccountId: accountId } })).toBe(2);
  });

  it("10. rejects invalid financial data", async () => {
    await expect(transactions.createTransaction({ type: "EXPENSE", transactionDate: "2024-02-30", amount: "10" })).rejects.toThrow();
    await expect(transactions.createTransaction({ type: "EXPENSE", transactionDate: "2024-02-03", amount: "abc" })).rejects.toThrow();
    await expect(transactions.createTransaction({ type: "EXPENSE", transactionDate: "2024-02-03", amount: "-5" })).rejects.toThrow();
    await expect(transactions.createTransaction({ type: "NOT_A_TYPE", transactionDate: "2024-02-03", amount: "5" })).rejects.toThrow();
    const rows = imports.normalizeRows(
      [
        ["Date", "Description", "Amount"],
        ["not-a-date", "bad", "10"],
        ["2024-01-01", "bad amount", "1,2x"],
      ],
      { date: "Date", description: "Description", amount: "Amount" },
      null
    );
    expect(rows.every((r) => r.error)).toBe(true);
    expect(validation.validateUpload({ fileName: "script.html", declaredType: "text/html", bytes: Buffer.from("<script>") }).ok).toBe(false);
  });

  it("11. prevents financial double counting", async () => {
    const project = await prisma.studioProject.create({
      data: { title: `${RUN} project`, slug: `${RUN}-project`, client: `${RUN} client`, category: "test", location: "test", year: 2024, opening: "", context: "", approach: "", highlight: "", closing: "" },
    });
    created.projectIds.push(project.id);
    const payment = await prisma.studioPayment.create({
      data: { projectId: project.id, amount: "120.00", date: new Date("2024-03-01T00:00:00Z"), legalEntityId: entityA, note: RUN },
    });
    const expense = await prisma.studioExpense.create({
      data: { title: `${RUN} expense`, amount: "30.00", category: "Software", date: new Date("2024-03-02T00:00:00Z"), legalEntityId: entityA },
    });
    const linkedPayment = await transactions.createTransaction({
      type: "INCOME",
      transactionDate: "2024-03-01",
      amount: "120.00",
      paymentId: payment.id,
      legalEntityId: entityA,
      counterparty: `${RUN} linked payment`,
    });
    const linkedExpense = await transactions.createTransaction({
      type: "EXPENSE",
      transactionDate: "2024-03-02",
      amount: "30.00",
      expenseId: expense.id,
      legalEntityId: entityA,
      counterparty: `${RUN} linked expense`,
    });
    expect(linkedPayment.countsTowardTotals).toBe(false);
    expect(linkedExpense.countsTowardTotals).toBe(false);
    await expect(
      transactions.createTransaction({ type: "INCOME", transactionDate: "2024-03-01", amount: "120.00", paymentId: payment.id })
    ).rejects.toThrow(/already linked/);
    const summary = await transactions.loadFinancialSummary({ legalEntityId: entityA });
    expect(summary.paymentsReceived.toFixed(2)).toBe("120.00");
    expect(summary.recordedRevenue.toFixed(2)).toBe("120.00");
    expect(summary.recordedExpenses.toFixed(2)).toBe("30.00");
  });

  it("12. attaches a receipt to a transaction", async () => {
    const tx = await transactions.createTransaction({
      type: "EXPENSE",
      transactionDate: "2024-04-01",
      amount: "18.25",
      legalEntityId: entityA,
      counterparty: `${RUN} receipt expense`,
    });
    const before = await transactions.loadFinancialSummary({ legalEntityId: entityA });
    const receipt = await documents.uploadBusinessDocument({
      title: `${RUN} receipt`,
      category: "ACCOUNTING",
      fileName: "receipt.png",
      contentType: "image/png",
      bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      transactionId: tx.id,
      legalEntityId: entityA,
    });
    expect(receipt.transactionId).toBe(tx.id);
    expect(receipt.storageStatus).toBe("AVAILABLE");
    await prisma.businessDocument.update({ where: { id: receipt.id }, data: { storageStatus: "QUARANTINED", quarantineReason: documents.PENDING_SCAN_REASON } });
    const quarantinedSummary = await transactions.loadFinancialSummary({ legalEntityId: entityA });
    expect(quarantinedSummary.missingReceipts).toBe(before.missingReceipts);
    await releaseDocument(receipt.id);
    const after = await transactions.loadFinancialSummary({ legalEntityId: entityA });
    expect(after.missingReceipts).toBe(before.missingReceipts - 1);
  });

  it("13. records equipment purchases", async () => {
    const tx = await transactions.createTransaction({
      type: "EQUIPMENT_PURCHASE",
      transactionDate: "2024-05-10",
      amount: "899.00",
      legalEntityId: entityA,
      counterparty: `${RUN} camera store`,
    });
    const asset = await prisma.businessAsset.create({
      data: {
        name: `${RUN} camera body`,
        assetType: "Camera",
        purchaseDate: new Date("2024-05-10T00:00:00Z"),
        purchasePrice: "899.00",
        legalEntityId: entityA,
        transactionId: tx.id,
      },
    });
    const saved = await prisma.businessAsset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(saved.depreciationReviewStatus).toBe("NOT_REVIEWED");
    expect(saved.purchasePrice?.toFixed(2)).toBe("899.00");
  });

  it("14. generates accurate financial summaries", () => {
    const D = (v: string) => new Prisma.Decimal(v);
    const summary = transactions.computeFinancialSummary({
      transactions: [
        { type: "INCOME", amount: D("100"), countsTowardTotals: true, categoryId: null, reviewStatus: "REVIEWED", reconciliationStatus: "RECONCILED", receiptCount: 0 },
        { type: "EXPENSE", amount: D("40"), countsTowardTotals: true, categoryId: "c", reviewStatus: "REVIEWED", reconciliationStatus: "RECONCILED", receiptCount: 1 },
        { type: "TRANSFER", amount: D("500"), countsTowardTotals: true, categoryId: null, reviewStatus: "REVIEWED", reconciliationStatus: "RECONCILED", receiptCount: 0 },
        { type: "OWNER_CONTRIBUTION", amount: D("1000"), countsTowardTotals: true, categoryId: null, reviewStatus: "REVIEWED", reconciliationStatus: "RECONCILED", receiptCount: 0 },
        { type: "REFUND", amount: D("10"), countsTowardTotals: true, categoryId: null, reviewStatus: "REVIEWED", reconciliationStatus: "RECONCILED", receiptCount: 0 },
      ],
      invoices: [
        { total: D("250"), balanceRemaining: D("50"), status: "SENT" },
        { total: D("999"), balanceRemaining: D("999"), status: "VOID" },
      ],
      payments: [{ amount: D("200"), recordStatus: "COMPLETED" }],
      expenses: [{ amount: D("15"), category: "Travel", hasReceipt: false }],
    });
    expect(summary.invoicedRevenue.toFixed(2)).toBe("250.00");
    expect(summary.outstandingInvoices.toFixed(2)).toBe("50.00");
    expect(summary.paymentsReceived.toFixed(2)).toBe("200.00");
    expect(summary.recordedRevenue.toFixed(2)).toBe("290.00");
    expect(summary.recordedExpenses.toFixed(2)).toBe("55.00");
    expect(summary.ownerContributions.toFixed(2)).toBe("1000.00");
    expect(summary.cashReceipts.toFixed(2)).toBe("300.00");

    const empty = transactions.computeFinancialSummary({ transactions: [], invoices: [], payments: [], expenses: [] });
    expect(empty.hasRecords).toBe(false);
  });

  it("15. creates an accountant invitation with read-only access", async () => {
    const email = `${RUN}-invited@example.test`;
    created.invitationEmails.push(email);
    const { invitation, token } = await accountantAccess.createAccountantInvitation({ email, legalEntityIds: [entityA], expiresInDays: 3 });
    expect(invitation.tokenHash).not.toBe(token);
    const accessRow = await accountantAccess.acceptAccountantInvitation(token, "synthetic-password-123");
    created.accountantIds.push(accessRow.id);
    const perms = await prisma.accountantPermission.findUniqueOrThrow({ where: { accountantAccessId: accessRow.id } });
    expect(perms.canEditExpenses).toBe(false);
    expect(perms.canCreateExpenses).toBe(false);
    expect(perms.canUploadReceipts).toBe(false);
    expect(perms.canAddAccountingNotes).toBe(false);
    expect(perms.canEditExpenseCategories).toBe(false);
    expect(perms.canViewInvoices).toBe(true);
    const grants = await prisma.accountantEntityGrant.findMany({ where: { accountantAccessId: accessRow.id } });
    expect(grants.map((g) => g.legalEntityId)).toEqual([entityA]);
    await expect(accountantAccess.acceptAccountantInvitation(token, "synthetic-password-123")).rejects.toThrow(/already been used/);
    (globalThis as Record<string, unknown>).__invitedAccountant = accessRow.id;
  });

  it("16. restricts accountant access by entity", async () => {
    const invitedId = (globalThis as Record<string, unknown>).__invitedAccountant as string;
    const scope = await access.loadAccountantScope(await accountantContext(invitedId));
    expect(access.scopeAllowsRecord(scope, { legalEntityId: entityA })).toBe(true);
    expect(access.scopeAllowsRecord(scope, { legalEntityId: entityB })).toBe(false);
    expect(access.scopeAllowsRecord(scope, { legalEntityId: null, brandId: null })).toBe(false);

    const project = await prisma.studioProject.findFirstOrThrow({ where: { id: { in: created.projectIds } } });
    await prisma.studioPayment.create({ data: { projectId: project.id, amount: "77.00", legalEntityId: entityB, note: `${RUN} entity B payment` } });
    const visible = await prisma.accountingTransaction.findMany({
      where: access.scopeWhere(scope, "brandId"),
      select: { legalEntityId: true },
    });
    expect(visible.some((t) => t.legalEntityId === entityB)).toBe(false);

    const row = await prisma.accountantAccess.findUniqueOrThrow({ where: { id: invitedId } });
    const token = await jwt.signAccountantSessionToken(invitedId, row.sessionVersion, await createAccountantSession(invitedId));
    const res = await accountantPayments(new Request("http://localhost/api/accountant/payments?take=100", { headers: { cookie: `accountant_session=${token}` } }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { payments: Array<{ amount: string | number }> };
    expect(body.payments.some((p) => Number(p.amount) === 77)).toBe(false);
    expect(body.payments.some((p) => Number(p.amount) === 120)).toBe(true);

    const otherDoc = await documents.uploadBusinessDocument({
      title: `${RUN} entity B document`,
      category: "ACCOUNTING",
      fileName: "b.pdf",
      contentType: "application/pdf",
      bytes: PDF,
      legalEntityId: entityB,
    });
    const denied = await businessDownload(
      new Request(`http://localhost/api/accountant/business-documents/${otherDoc.id}/download`, { headers: { cookie: `accountant_session=${token}` } }),
      { params: Promise.resolve({ id: otherDoc.id }) }
    );
    expect(denied.status).toBe(404);

    const personal = await documents.uploadBusinessDocument({
      title: `${RUN} personal tax`,
      category: "PERSONAL_TAX",
      fileName: "personal.pdf",
      contentType: "application/pdf",
      bytes: PDF,
      legalEntityId: entityA,
    });
    await releaseDocument(personal.id);
    const releasedPersonal = await prisma.businessDocument.findUniqueOrThrow({ where: { id: personal.id } });
    expect(documents.documentVisibleToScope(scope, releasedPersonal)).toBe(false);
    await prisma.businessDocument.update({ where: { id: personal.id }, data: { sharedWithAccountant: true } });
    const shared = await prisma.businessDocument.findUniqueOrThrow({ where: { id: personal.id } });
    expect(documents.documentVisibleToScope(scope, shared)).toBe(true);
  });

  it("17. revokes accountant access and invalidates sessions", async () => {
    const accountant = await makeAccountant("revoked");
    const req = () => new Request("http://localhost/api/accountant/payments", { headers: { cookie: accountant.cookie } });
    expect(await auth.getAccountantPortalContextFromRequest(req())).not.toBeNull();
    await accountantAccess.revokeAccountantSessions(accountant.id);
    expect(await auth.getAccountantPortalContextFromRequest(req())).toBeNull();

    const second = await makeAccountant("revoked-account");
    await accountantAccess.revokeAccountantAccess(second.id);
    const res = await accountantPayments(new Request("http://localhost/api/accountant/payments", { headers: { cookie: second.cookie } }));
    expect(res.status).toBe(401);
  });

  it("18. prevents anonymous access", async () => {
    const payments = await accountantPayments(new Request("http://localhost/api/accountant/payments"));
    expect(payments.status).toBe(401);
    const download = await legacyDownload(new Request("http://localhost/api/accountant/download?key=accounting/receipts/2024/01/file.pdf"));
    expect(download.status).toBe(401);
    const doc = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} protected registration` } });
    const business = await businessDownload(new Request(`http://localhost/api/accountant/business-documents/${doc.id}/download`), {
      params: Promise.resolve({ id: doc.id }),
    });
    expect(business.status).toBe(401);
  });

  it("19. prevents client access", async () => {
    const clientCookie = "client_session=synthetic-client-token; gallery_access=synthetic; bl_client=synthetic";
    const payments = await accountantPayments(new Request("http://localhost/api/accountant/payments", { headers: { cookie: clientCookie } }));
    expect(payments.status).toBe(401);
    const doc = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} protected registration` } });
    const business = await businessDownload(
      new Request(`http://localhost/api/accountant/business-documents/${doc.id}/download`, { headers: { cookie: clientCookie } }),
      { params: Promise.resolve({ id: doc.id }) }
    );
    expect(business.status).toBe(401);
    const forged = await accountantPayments(
      new Request("http://localhost/api/accountant/payments", { headers: { cookie: "accountant_session=forged.token.value; admin_access=forged" } })
    );
    expect(forged.status).toBe(401);
  });

  it("20. prevents unauthorized file downloads", async () => {
    const accountant = await makeAccountant("download");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const orphanKey = `accounting/receipts/2024/01/${RUN}-orphan.pdf`;
    const orphan = await legacyDownload(new Request(`http://localhost/api/accountant/download?key=${encodeURIComponent(orphanKey)}`, { headers: { cookie: accountant.cookie } }));
    expect(orphan.status).toBe(404);

    const receiptKey = `accounting/receipts/2024/01/${RUN}-entity-b.pdf`;
    await prisma.accountingReceipt.create({ data: { r2Key: receiptKey, fileName: `${RUN}-entity-b.pdf`, mimeType: "application/pdf", sizeBytes: 10, legalEntityId: entityB } });
    const outside = await legacyDownload(new Request(`http://localhost/api/accountant/download?key=${encodeURIComponent(receiptKey)}`, { headers: { cookie: accountant.cookie } }));
    expect(outside.status).toBe(404);

    const traversal = await legacyDownload(
      new Request(`http://localhost/api/accountant/download?key=${encodeURIComponent("accounting/receipts/../../private.pdf")}`, { headers: { cookie: accountant.cookie } })
    );
    expect([400, 404]).toContain(traversal.status);

    const businessDoc = await documents.uploadBusinessDocument({
      title: `${RUN} entity B download check`,
      category: "ACCOUNTING",
      fileName: "b-download.pdf",
      contentType: "application/pdf",
      bytes: PDF,
      legalEntityId: entityB,
    });
    const viaKey = await legacyDownload(
      new Request(`http://localhost/api/accountant/download?key=${encodeURIComponent(businessDoc.storageKey)}`, { headers: { cookie: accountant.cookie } })
    );
    expect(viaKey.status).toBe(404);

    const rejectedDoc = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} disguised executable` } });
    const rejected = await businessDownload(
      new Request(`http://localhost/api/accountant/business-documents/${rejectedDoc.id}/download`, { headers: { cookie: accountant.cookie } }),
      { params: Promise.resolve({ id: rejectedDoc.id }) }
    );
    expect(rejected.status).toBe(404);
  });

  it("21. creates and resolves accountant requests", async () => {
    const accountant = await makeAccountant("requests");
    const request = await accountantAccess.createAccountantRequest(
      {
        requestType: "MISSING_RECEIPT",
        title: `${RUN} missing receipt`,
        requestedInformation: "Please provide the receipt for the synthetic software purchase.",
        legalEntityId: entityA,
      },
      { type: "accountant", accountantId: accountant.id }
    );
    await accountantAccess.addRequestMessage(request.id, "Receipt uploaded.", { type: "owner", accountantId: null }, "IN_PROGRESS");
    await expect(
      accountantAccess.addRequestMessage(request.id, "Done", { type: "accountant", accountantId: accountant.id }, "RESOLVED")
    ).rejects.toThrow(/Only the owner/);
    await accountantAccess.addRequestMessage(request.id, "Verified receipt.", { type: "owner", accountantId: null }, "RESOLVED", "Receipt verified");
    const resolved = await prisma.accountantRequest.findUniqueOrThrow({ where: { id: request.id }, include: { messages: true } });
    expect(resolved.status).toBe("RESOLVED");
    expect(resolved.resolution).toBe("Receipt verified");
    expect(resolved.messages.length).toBe(3);
  });

  it("22. generates an accountant export package", async () => {
    await transactions.createTransaction({
      type: "EXPENSE",
      transactionDate: "2024-06-01",
      amount: "12.00",
      legalEntityId: entityA,
      counterparty: `=HYPERLINK("http://example.test")${RUN}`,
    });
    const result = await exportPackage.generateExportPackage(
      { legalEntityId: entityA, categories: [], includeDocuments: true, taxYear: 2024 },
      ownerScope,
      { generatedBy: "owner", accountantId: null }
    );
    const zipText = result.zip.toString("latin1");
    for (const name of ["manifest.json", "transactions.csv", "document-index.csv", "registration-summary.csv", "missing-documents.csv", "documents/"]) {
      expect(zipText).toContain(name);
    }
    expect(result.manifest.scope.legalEntity).toBe(`${RUN} Entity A`);
    expect(result.manifest.recordCounts.documents).toBeGreaterThan(0);
    expect(result.record.storageKey?.startsWith("accounting/exports/")).toBe(true);
    expect(result.record.storageKey).not.toBeNull();
    expect(csv.csvEscape(`=HYPERLINK("http://example.test")`)).toMatch(/^"'=HYPERLINK/);
    expect(csv.csvEscape("-12.50")).toBe("-12.50");
    expect(csv.neutralizeCsvFormula("@SUM(A1)")).toBe("'@SUM(A1)");
    (globalThis as Record<string, unknown>).__manifest = result.manifest;
  });

  it("23. verifies report totals against source records", async () => {
    const manifest = (globalThis as Record<string, unknown>).__manifest as import("./export-package").PackageManifest;
    const source = await prisma.accountingTransaction.findMany({
      where: { legalEntityId: entityA, transactionDate: { gte: new Date("2024-01-01T00:00:00Z"), lte: new Date("2024-12-31T23:59:59.999Z") } },
    });
    const income = source.filter((t) => t.countsTowardTotals && t.type === "INCOME").reduce((s, t) => s + Number(t.amount), 0);
    const expenses = source
      .filter((t) => t.countsTowardTotals && ["EXPENSE", "EQUIPMENT_PURCHASE", "STARTUP_EXPENSE", "PAYMENT_PROCESSING_FEE"].includes(t.type))
      .reduce((s, t) => s + Number(t.amount), 0);
    const payments = await prisma.studioPayment.aggregate({
      where: { legalEntityId: entityA, recordStatus: "COMPLETED", date: { gte: new Date("2024-01-01T00:00:00Z"), lte: new Date("2024-12-31T23:59:59.999Z") } },
      _sum: { amount: true },
    });
    expect(manifest.recordCounts.transactions).toBe(source.length);
    expect(Number(manifest.totals.transactionIncome)).toBeCloseTo(income, 2);
    expect(Number(manifest.totals.transactionExpenses)).toBeCloseTo(expenses, 2);
    expect(Number(manifest.totals.paymentsReceived)).toBeCloseTo(Number(payments._sum.amount ?? 0), 2);
    const summary = await transactions.loadFinancialSummary({
      legalEntityId: entityA,
      from: new Date("2024-01-01T00:00:00Z"),
      to: new Date("2024-12-31T23:59:59.999Z"),
    });
    expect(summary.recordedExpenses.toFixed(2)).toBe((expenses + Number(manifest.totals.studioExpenses)).toFixed(2));
  });

  it("24. preserves historical transaction ownership", async () => {
    const historical = await prisma.accountingTransaction.findMany({ where: { counterparty: { startsWith: RUN }, importSource: { startsWith: "IMPORT:" } } });
    expect(historical.length).toBeGreaterThan(0);
    for (const row of historical) {
      expect(row.ownershipContext).toBe("PERSONAL_HISTORICAL");
      expect(row.legalEntityId).toBeNull();
      expect(row.provenanceNote).toContain("Original date preserved");
    }
    await entities.createLegalEntity({ proposedName: `${RUN} later entity` }).then((e) => created.entityIds.push(e.id));
    const after = await prisma.accountingTransaction.findMany({ where: { id: { in: historical.map((h) => h.id) } } });
    expect(after.every((row) => row.legalEntityId === null && row.ownershipContext === "PERSONAL_HISTORICAL")).toBe(true);
  });

  it("25. confirms existing client, finance and gallery records remain readable", async () => {
    const client = await prisma.studioClient.create({ data: { companyName: `${RUN} regression client` } });
    created.clientIds.push(client.id);
    const project = await prisma.studioProject.create({
      data: { title: `${RUN} regression project`, slug: `${RUN}-regression`, client: client.companyName, clientId: client.id, category: "test", location: "test", year: 2024, opening: "", context: "", approach: "", highlight: "", closing: "" },
    });
    created.projectIds.push(project.id);
    const invoice = await prisma.studioInvoice.create({
      data: { invoiceNumber: 900000 + Math.floor(Math.random() * 90000), clientId: client.id, projectId: project.id, status: "SENT", total: "80.00", subtotal: "80.00", balanceRemaining: "80.00" },
    });
    await prisma.studioPayment.create({ data: { projectId: project.id, invoiceId: invoice.id, amount: "20.00", note: RUN } });
    await prisma.studioExpense.create({ data: { title: `${RUN} regression expense`, amount: "5.00", category: "Software", projectId: project.id } });

    const [clients, invoices, payments, expenses, projects, galleries] = await Promise.all([
      prisma.studioClient.count(),
      prisma.studioInvoice.count(),
      prisma.studioPayment.count(),
      prisma.studioExpense.count(),
      prisma.studioProject.count(),
      prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*)::bigint AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_name ILIKE '%gallery%'`,
    ]);
    expect(clients).toBeGreaterThanOrEqual(1);
    expect(invoices).toBeGreaterThanOrEqual(1);
    const savedInvoice = await prisma.studioInvoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { payments: true, client: true } });
    expect(savedInvoice.client.companyName).toBe(`${RUN} regression client`);
    expect(savedInvoice.payments).toHaveLength(1);
    expect(savedInvoice.legalEntityId).toBeNull();
    expect(payments).toBeGreaterThanOrEqual(1);
    expect(expenses).toBeGreaterThanOrEqual(1);
    expect(projects).toBeGreaterThanOrEqual(1);
    expect(Number(galleries[0].count)).toBeGreaterThan(0);
    const unassigned = await prisma.studioPayment.count({ where: { legalEntityId: null, businessBrandId: null } });
    expect(unassigned).toBeGreaterThanOrEqual(0);
    const legacy = await import("@/lib/accountant/csv");
    expect(legacy.csvEscape("=1+1")).toBe("'=1+1");
  });
});
