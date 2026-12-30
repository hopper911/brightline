import { PassThrough } from "node:stream";
import { ZipArchive } from "archiver";
import { Prisma, type DocumentCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { rowsToCsv } from "./csv";
import { DOCUMENT_CATEGORY_LABELS } from "./constants";
import { documentScopeWhere } from "./documents";
import { BusinessRuleError } from "./entities";
import { isoDate, sumMoney } from "./money";
import { scopeWhere, type AccountantScope } from "./access";
import { scanCleared } from "./file-access";
import { buildBusinessDocumentKey, getPrivateObject, putPrivateObject } from "./storage";
import { labelize } from "./constants";

export const MAX_PACKAGE_DOCUMENTS = 200;
export const MAX_PACKAGE_BYTES = 150 * 1024 * 1024;
export const PACKAGE_DOWNLOAD_TTL_MS = 24 * 60 * 60 * 1000;

export type PackageSelection = {
  legalEntityId?: string | null;
  brandId?: string | null;
  taxYear?: number | null;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  categories: DocumentCategory[];
  includeDocuments: boolean;
};

type ZipFile = { name: string; content: Buffer | string };

export async function buildZip(files: ZipFile[]): Promise<Buffer> {
  const archive = new ZipArchive({ zlib: { level: 6 } });
  const stream = new PassThrough();
  const chunks: Buffer[] = [];
  stream.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<void>((resolve, reject) => {
    stream.on("end", () => resolve());
    stream.on("error", reject);
    archive.on("error", reject);
  });
  archive.pipe(stream);
  for (const file of files) {
    archive.append(typeof file.content === "string" ? Buffer.from(file.content, "utf8") : file.content, { name: file.name });
  }
  await archive.finalize();
  await done;
  return Buffer.concat(chunks);
}

function periodFor(selection: PackageSelection): { start: Date | null; end: Date | null } {
  if (selection.periodStart || selection.periodEnd) {
    return { start: selection.periodStart ?? null, end: selection.periodEnd ?? null };
  }
  if (selection.taxYear) {
    return {
      start: new Date(Date.UTC(selection.taxYear, 0, 1)),
      end: new Date(Date.UTC(selection.taxYear, 11, 31, 23, 59, 59, 999)),
    };
  }
  return { start: null, end: null };
}

function dateRange(start: Date | null, end: Date | null) {
  if (!start && !end) return undefined;
  return { gte: start ?? undefined, lte: end ?? undefined };
}

function safeEntryName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "_").replace(/\.\.+/g, "_").slice(0, 150) || "file";
}

/** Accountant permissions that gate individual package sections. Export permission never overrides them. */
export type PackagePermissions = {
  canViewTransactions: boolean;
  canViewInvoices: boolean;
  canViewPayments: boolean;
  canViewExpenses: boolean;
  canDownloadDocuments: boolean;
};

export const PACKAGE_SECTION_PERMISSIONS = {
  transactions: "canViewTransactions",
  invoices: "canViewInvoices",
  payments: "canViewPayments",
  expenses: "canViewExpenses",
  documents: "canDownloadDocuments",
} as const satisfies Record<string, keyof PackagePermissions>;

export type PackageSection = keyof typeof PACKAGE_SECTION_PERMISSIONS;

export const OWNER_PACKAGE_PERMISSIONS: PackagePermissions = {
  canViewTransactions: true,
  canViewInvoices: true,
  canViewPayments: true,
  canViewExpenses: true,
  canDownloadDocuments: true,
};

export function permittedPackageSections(permissions: PackagePermissions): PackageSection[] {
  return (Object.keys(PACKAGE_SECTION_PERMISSIONS) as PackageSection[]).filter((s) => permissions[PACKAGE_SECTION_PERMISSIONS[s]]);
}

export async function collectPackage(
  selection: PackageSelection,
  scope: AccountantScope,
  permissions: PackagePermissions = OWNER_PACKAGE_PERMISSIONS
) {
  const { start, end } = periodFor(selection);
  const range = dateRange(start, end);
  const entityFilter = selection.legalEntityId ? { legalEntityId: selection.legalEntityId } : {};
  const txBrand = selection.brandId ? { brandId: selection.brandId } : {};
  const legacyBrand = selection.brandId ? { businessBrandId: selection.brandId } : {};

  if (!scope.unrestricted) {
    if (selection.legalEntityId && !scope.entityIds.includes(selection.legalEntityId)) {
      throw new BusinessRuleError("The selected entity is outside your access.", 403);
    }
    if (selection.brandId && scope.brandIds.length > 0 && !scope.brandIds.includes(selection.brandId)) {
      throw new BusinessRuleError("The selected brand is outside your access.", 403);
    }
  }

  const newScope = scopeWhere(scope, "brandId");
  const legacyScope = scopeWhere(scope, "businessBrandId");

  const [entity, brand, registrations, transactions, invoices, payments, expenses, assets, documents, requests, accounts, receipts] =
    await Promise.all([
      selection.legalEntityId
        ? prisma.legalEntity.findUnique({
            where: { id: selection.legalEntityId },
            include: { owners: true, registeredAgents: { where: { isCurrent: true } }, addresses: { where: { isCurrent: true } }, taxProfile: true },
          })
        : Promise.resolve(null),
      selection.brandId ? prisma.businessBrand.findUnique({ where: { id: selection.brandId } }) : Promise.resolve(null),
      prisma.businessRegistration.findMany({
        where: { AND: [scopeWhere(scope, "brandId", { entityRequired: true }), entityFilter, txBrand] },
        orderBy: { createdAt: "asc" },
      }),
      prisma.accountingTransaction.findMany({
        where: { AND: [newScope, entityFilter, txBrand, range ? { transactionDate: range } : {}] },
        include: { category: { select: { name: true } }, financialAccount: { select: { nickname: true } }, _count: { select: { documents: true } } },
        orderBy: { transactionDate: "asc" },
      }),
      prisma.studioInvoice.findMany({
        where: {
          AND: [
            legacyScope,
            entityFilter,
            legacyBrand,
            range ? { OR: [{ issuedAt: range }, { issuedAt: null, createdAt: range }] } : {},
          ],
        },
        include: { client: { select: { companyName: true } } },
        orderBy: { invoiceNumber: "asc" },
      }),
      prisma.studioPayment.findMany({
        where: { AND: [legacyScope, entityFilter, legacyBrand, range ? { date: range } : {}] },
        include: { invoice: { select: { invoiceNumber: true } }, project: { select: { title: true } } },
        orderBy: { date: "asc" },
      }),
      prisma.studioExpense.findMany({
        where: { AND: [legacyScope, entityFilter, legacyBrand, range ? { date: range } : {}] },
        orderBy: { date: "asc" },
      }),
      prisma.businessAsset.findMany({
        where: { AND: [newScope, entityFilter, txBrand, range ? { OR: [{ purchaseDate: range }, { purchaseDate: null }] } : {}] },
        orderBy: { purchaseDate: "asc" },
      }),
      prisma.businessDocument.findMany({
        where: {
          AND: [
            documentScopeWhere(scope),
            entityFilter,
            txBrand,
            { storageStatus: "AVAILABLE", scanStatus: "CLEAN" },
            selection.categories.length ? { category: { in: selection.categories } } : {},
            selection.taxYear ? { OR: [{ taxYear: selection.taxYear }, { taxYear: null }] } : {},
          ],
        },
        orderBy: [{ category: "asc" }, { title: "asc" }],
      }),
      prisma.accountantRequest.findMany({
        where: { AND: [newScope, entityFilter, txBrand, { status: { in: ["OPEN", "IN_PROGRESS", "WAITING_ON_OWNER"] } }] },
        orderBy: { createdAt: "asc" },
      }),
      prisma.financialAccount.findMany({ where: { AND: [newScope, entityFilter, txBrand] }, orderBy: { nickname: "asc" } }),
      prisma.accountingReceipt.findMany({
        where: { AND: [legacyScope, entityFilter, legacyBrand] },
        select: { id: true, fileName: true, studioExpenseId: true, createdAt: true },
      }),
    ]);

  const sections = permittedPackageSections(permissions);
  const allowed = (section: PackageSection) => sections.includes(section);
  return {
    start,
    end,
    entity,
    brand,
    registrations,
    transactions: allowed("transactions") ? transactions : [],
    invoices: allowed("invoices") ? invoices : [],
    payments: allowed("payments") ? payments : [],
    expenses: allowed("expenses") ? expenses : [],
    assets,
    documents: allowed("documents") ? documents.filter(scanCleared) : [],
    requests,
    accounts: allowed("transactions") ? accounts : [],
    receipts: allowed("expenses") ? receipts : [],
    sections,
  };
}

export type PackageManifest = {
  generatedAt: string;
  reportingPeriod: { start: string | null; end: string | null; taxYear: number | null };
  scope: { legalEntity: string | null; brand: string | null; documentCategories: string[] };
  files: Array<{ name: string; records?: number }>;
  recordCounts: Record<string, number>;
  totals: Record<string, string>;
  knownMissingRecords: string[];
  unresolvedClassificationIssues: string[];
  /** Permission-gated sections included in this package. */
  sections?: PackageSection[];
  notice: string;
};

export async function generateExportPackage(
  selection: PackageSelection,
  scope: AccountantScope,
  actor: { generatedBy: string; accountantId: string | null },
  permissions: PackagePermissions = OWNER_PACKAGE_PERMISSIONS
) {
  const data = await collectPackage(selection, scope, permissions);
  const files: ZipFile[] = [];
  const manifestFiles: PackageManifest["files"] = [];
  const add = (name: string, content: Buffer | string, records?: number) => {
    files.push({ name, content });
    manifestFiles.push({ name, records });
  };

  const profile = {
    legalEntity: data.entity
      ? {
          proposedName: data.entity.proposedName,
          verifiedLegalName: data.entity.verifiedLegalName,
          legalStructure: data.entity.legalStructure,
          formationStatus: data.entity.formationStatus,
          formationJurisdiction: data.entity.formationJurisdiction,
          formationDate: isoDate(data.entity.formationDate) || null,
          registrationIdentifier: data.entity.registrationIdentifier,
          maskedEin: data.entity.maskedEin,
          registrationVerified: Boolean(data.entity.registrationVerifiedAt),
          owners: data.entity.owners.map((o) => ({ name: o.name, role: o.role, ownershipPercent: o.ownershipPercent?.toString() ?? null })),
          registeredAgents: data.entity.registeredAgents.map((a) => ({ name: a.name, organization: a.organization })),
          addresses: data.entity.addresses.map((a) => [a.addressLine1, a.addressLine2, a.city, a.region, a.postalCode].filter(Boolean).join(", ")),
          taxClassification: data.entity.taxProfile?.taxClassification ?? null,
          taxVerificationStatus: data.entity.taxProfile?.verificationStatus ?? "UNVERIFIED",
        }
      : null,
    brand: data.brand ? { name: data.brand.name, website: data.brand.website, industry: data.brand.industry } : null,
  };
  add("business-profile.json", JSON.stringify(profile, null, 2));

  add(
    "registration-summary.csv",
    rowsToCsv(
      ["type", "agency", "jurisdiction", "applicability", "status", "verified", "reference", "filingDate", "effectiveDate", "expirationDate", "renewalDeadline"],
      data.registrations.map((r) => [
        r.registrationType,
        r.governmentAgency,
        r.jurisdiction,
        r.applicability,
        r.status,
        r.verified ? "yes" : "no",
        r.referenceNumber,
        isoDate(r.filingDate),
        isoDate(r.effectiveDate),
        isoDate(r.expirationDate),
        isoDate(r.renewalDeadline),
      ])
    ),
    data.registrations.length
  );

  add(
    "transactions.csv",
    rowsToCsv(
      ["date", "type", "amount", "currency", "account", "counterparty", "category", "businessPurpose", "taxAmount", "reviewStatus", "reconciliationStatus", "ownershipContext", "importSource", "countedInTotals", "linkedInvoiceId", "linkedPaymentId", "linkedExpenseId", "receipts", "notes"],
      data.transactions.map((t) => [
        isoDate(t.transactionDate),
        t.type,
        t.amount.toFixed(2),
        t.currency,
        t.financialAccount?.nickname,
        t.counterparty,
        t.category?.name,
        t.businessPurpose,
        t.taxAmount?.toFixed(2),
        t.reviewStatus,
        t.reconciliationStatus,
        t.ownershipContext,
        t.importSource,
        t.countsTowardTotals ? "yes" : "no",
        t.invoiceId,
        t.paymentId,
        t.expenseId,
        t._count.documents,
        t.notes,
      ])
    ),
    data.transactions.length
  );

  add(
    "invoice-register.csv",
    rowsToCsv(
      ["invoiceNumber", "client", "status", "issued", "due", "subtotal", "tax", "total", "amountPaid", "balanceRemaining"],
      data.invoices.map((i) => [
        i.invoiceNumber,
        i.client.companyName,
        i.status,
        isoDate(i.issuedAt),
        isoDate(i.dueAt),
        i.subtotal.toFixed(2),
        i.tax.toFixed(2),
        i.total.toFixed(2),
        i.amountPaid.toFixed(2),
        i.balanceRemaining.toFixed(2),
      ])
    ),
    data.invoices.length
  );

  add(
    "payment-register.csv",
    rowsToCsv(
      ["date", "amount", "type", "status", "method", "invoiceNumber", "project", "note"],
      data.payments.map((p) => [isoDate(p.date), p.amount.toFixed(2), p.type, p.recordStatus, p.paymentMethod, p.invoice?.invoiceNumber, p.project.title, p.note])
    ),
    data.payments.length
  );

  add(
    "expense-register.csv",
    rowsToCsv(
      ["source", "date", "amount", "category", "vendorOrCounterparty", "description", "hasReceipt"],
      [
        ...data.expenses.map((e) => [
          "studio expense",
          isoDate(e.date),
          e.amount.toFixed(2),
          e.category,
          e.vendor,
          e.title ?? e.description,
          e.receiptKey || e.receiptPath ? "yes" : "no",
        ]),
        ...data.transactions
          .filter((t) => ["EXPENSE", "EQUIPMENT_PURCHASE", "STARTUP_EXPENSE", "PAYMENT_PROCESSING_FEE"].includes(t.type))
          .map((t) => [
            t.countsTowardTotals ? "transaction" : "transaction linked to studio expense (excluded from totals)",
            isoDate(t.transactionDate),
            t.amount.toFixed(2),
            t.category?.name ?? "",
            t.counterparty,
            t.businessPurpose,
            t._count.documents > 0 ? "yes" : "no",
          ]),
      ]
    ),
    data.expenses.length
  );

  add(
    "equipment-register.csv",
    rowsToCsv(
      ["name", "type", "purchaseDate", "purchasePrice", "vendor", "manufacturer", "model", "serialNumber", "businessUsePercent", "condition", "disposalDate", "disposalProceeds", "depreciationReview"],
      data.assets.map((a) => [
        a.name,
        a.assetType,
        isoDate(a.purchaseDate),
        a.purchasePrice?.toFixed(2),
        a.vendor,
        a.manufacturer,
        a.model,
        a.serialNumber,
        a.businessUsePercent?.toString(),
        a.condition,
        isoDate(a.disposalDate),
        a.disposalProceeds?.toFixed(2),
        a.depreciationReviewStatus,
      ])
    ),
    data.assets.length
  );

  add(
    "financial-accounts.csv",
    rowsToCsv(
      ["nickname", "institution", "type", "currency", "maskedIdentifier", "status", "lastReconciled"],
      data.accounts.map((a) => [a.nickname, a.institution, a.accountType, a.currency, a.maskedIdentifier, a.status, isoDate(a.lastReconciledAt)])
    ),
    data.accounts.length
  );

  const reconciled = data.transactions.filter((t) => t.reconciliationStatus === "RECONCILED").length;
  add(
    "reconciliation-summary.csv",
    rowsToCsv(
      ["measure", "value"],
      [
        ["transactions", data.transactions.length],
        ["reconciled", reconciled],
        ["unreconciled", data.transactions.filter((t) => t.reconciliationStatus === "UNRECONCILED").length],
        ["disputed", data.transactions.filter((t) => t.reconciliationStatus === "DISPUTED").length],
        ["accounts", data.accounts.length],
      ]
    )
  );

  const missingTransactions = data.transactions.filter(
    (t) => ["EXPENSE", "EQUIPMENT_PURCHASE", "STARTUP_EXPENSE", "PAYMENT_PROCESSING_FEE"].includes(t.type) && t.countsTowardTotals && t._count.documents === 0
  );
  const missingExpenses = data.expenses.filter((e) => !e.receiptKey && !e.receiptPath && !data.receipts.some((r) => r.studioExpenseId === e.id));
  const missing: string[] = [
    ...missingTransactions.map((t) => `Transaction ${isoDate(t.transactionDate)} ${t.counterparty ?? ""} ${t.amount.toFixed(2)}: no receipt attached`),
    ...missingExpenses.map((e) => `Studio expense ${isoDate(e.date)} ${e.title ?? e.vendor ?? e.category} ${e.amount.toFixed(2)}: no receipt attached`),
    ...data.registrations.filter((r) => r.applicability === "REQUIRED" && !r.verified).map((r) => `Registration ${r.registrationType} (${r.jurisdiction}): not verified`),
    ...(Object.keys(PACKAGE_SECTION_PERMISSIONS) as PackageSection[])
      .filter((section) => !data.sections.includes(section))
      .map((section) => `Section "${section}" omitted: not permitted for this account`),
  ];
  add("missing-documents.csv", rowsToCsv(["item"], missing.map((m) => [m])), missing.length);

  add(
    "pending-accountant-questions.csv",
    rowsToCsv(
      ["type", "title", "priority", "status", "dueDate", "requestedInformation"],
      data.requests.map((r) => [r.requestType, r.title, r.priority, r.status, isoDate(r.dueDate), r.requestedInformation])
    ),
    data.requests.length
  );

  const unresolved = [
    ...data.transactions
      .filter((t) => t.classificationQuestion || t.reviewStatus === "QUESTION" || t.reviewStatus === "NEEDS_REVIEW")
      .map((t) => `Transaction ${isoDate(t.transactionDate)} ${t.counterparty ?? ""}: ${t.classificationQuestion ?? labelize(t.reviewStatus)}`),
    ...data.requests.filter((r) => r.requestType === "UNCLEAR_EXPENSE_CLASSIFICATION").map((r) => `Request: ${r.title}`),
  ];

  const indexRows: Array<Array<string>> = [];
  let includedDocuments = 0;
  let totalBytes = 0;
  const usedNames = new Set<string>();
  if (selection.includeDocuments) {
    for (const doc of data.documents.slice(0, MAX_PACKAGE_DOCUMENTS)) {
      if (totalBytes + doc.sizeBytes > MAX_PACKAGE_BYTES) {
        missing.push(`Document "${doc.title}" omitted because the package size limit was reached`);
        continue;
      }
      let bytes: Buffer;
      try {
        bytes = await getPrivateObject(doc.storageKey);
      } catch {
        missing.push(`Document "${doc.title}" could not be read from storage`);
        continue;
      }
      const folder = safeEntryName(DOCUMENT_CATEGORY_LABELS[doc.category] ?? doc.category);
      let name = `documents/${folder}/${safeEntryName(doc.fileName)}`;
      let n = 2;
      while (usedNames.has(name)) name = `documents/${folder}/${n++}-${safeEntryName(doc.fileName)}`;
      usedNames.add(name);
      add(name, bytes);
      totalBytes += bytes.length;
      includedDocuments += 1;
      indexRows.push([doc.title, DOCUMENT_CATEGORY_LABELS[doc.category] ?? doc.category, doc.taxYear?.toString() ?? "", name, doc.reviewStatus, doc.sha256 ?? ""]);
    }
    if (data.documents.length > MAX_PACKAGE_DOCUMENTS) {
      missing.push(`${data.documents.length - MAX_PACKAGE_DOCUMENTS} documents omitted because the package limit is ${MAX_PACKAGE_DOCUMENTS} files`);
    }
  }
  add(
    "document-index.csv",
    rowsToCsv(["title", "category", "taxYear", "file", "reviewStatus", "sha256"], indexRows),
    indexRows.length
  );

  const counted = data.transactions.filter((t) => t.countsTowardTotals);
  const billable = data.invoices.filter((i) => !["DRAFT", "VOID", "CANCELED"].includes(i.status));
  const totals = {
    transactionIncome: sumMoney(counted.filter((t) => t.type === "INCOME").map((t) => t.amount)).toFixed(2),
    transactionExpenses: sumMoney(
      counted.filter((t) => ["EXPENSE", "EQUIPMENT_PURCHASE", "STARTUP_EXPENSE", "PAYMENT_PROCESSING_FEE"].includes(t.type)).map((t) => t.amount)
    ).toFixed(2),
    invoicedRevenue: sumMoney(billable.map((i) => i.total)).toFixed(2),
    outstandingInvoices: sumMoney(billable.map((i) => i.balanceRemaining)).toFixed(2),
    paymentsReceived: sumMoney(data.payments.filter((p) => p.recordStatus === "COMPLETED").map((p) => p.amount)).toFixed(2),
    studioExpenses: sumMoney(data.expenses.map((e) => e.amount)).toFixed(2),
    assetPurchaseCost: sumMoney(data.assets.map((a) => a.purchasePrice ?? new Prisma.Decimal(0))).toFixed(2),
  };

  const manifest: PackageManifest = {
    generatedAt: new Date().toISOString(),
    reportingPeriod: { start: isoDate(data.start) || null, end: isoDate(data.end) || null, taxYear: selection.taxYear ?? null },
    scope: {
      legalEntity: data.entity?.verifiedLegalName ?? data.entity?.proposedName ?? null,
      brand: data.brand?.name ?? null,
      documentCategories: selection.categories.map((c) => DOCUMENT_CATEGORY_LABELS[c] ?? c),
    },
    files: [...manifestFiles, { name: "manifest.json" }],
    recordCounts: {
      registrations: data.registrations.length,
      transactions: data.transactions.length,
      invoices: data.invoices.length,
      payments: data.payments.length,
      studioExpenses: data.expenses.length,
      assets: data.assets.length,
      financialAccounts: data.accounts.length,
      documents: includedDocuments,
      pendingRequests: data.requests.length,
    },
    totals,
    knownMissingRecords: missing,
    unresolvedClassificationIssues: unresolved,
    sections: data.sections,
    notice:
      "Provisional bookkeeping export generated from recorded data. These figures are not audited or CPA-certified financial statements.",
  };
  files.push({ name: "manifest.json", content: JSON.stringify(manifest, null, 2) });

  const zip = await buildZip(files);
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `accountant-package-${stamp}.zip`;
  const storageKey = buildBusinessDocumentKey(fileName, "exports");
  await putPrivateObject(storageKey, zip, "application/zip");

  const record = await prisma.accountingExportPackage.create({
    data: {
      legalEntityId: selection.legalEntityId ?? null,
      brandId: selection.brandId ?? null,
      taxYear: selection.taxYear ?? null,
      periodStart: data.start,
      periodEnd: data.end,
      categories: selection.categories,
      storageKey,
      manifest: manifest as unknown as Prisma.InputJsonValue,
      fileName,
      sizeBytes: zip.length,
      generatedBy: actor.generatedBy,
      generatedByAccountantId: actor.accountantId,
      expiresAt: new Date(Date.now() + PACKAGE_DOWNLOAD_TTL_MS),
    },
  });
  return { record, manifest, zip };
}
