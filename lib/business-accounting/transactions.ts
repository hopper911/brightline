import {
  Prisma,
  type AccountingTransactionType,
  type OwnershipContext,
  type ReconciliationStatus,
  type TransactionReviewStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BusinessRuleError } from "./entities";
import { parseAmount, parseStrictDate, sumMoney, ZERO } from "./money";

export const TRANSACTION_TYPES: AccountingTransactionType[] = [
  "INCOME",
  "EXPENSE",
  "REFUND",
  "TRANSFER",
  "OWNER_CONTRIBUTION",
  "OWNER_DISTRIBUTION",
  "LOAN_PAYMENT",
  "EQUIPMENT_PURCHASE",
  "STARTUP_EXPENSE",
  "REIMBURSEMENT",
  "PAYMENT_PROCESSING_FEE",
];

export const REVENUE_TYPES: AccountingTransactionType[] = ["INCOME"];
export const EXPENSE_TYPES: AccountingTransactionType[] = [
  "EXPENSE",
  "EQUIPMENT_PURCHASE",
  "STARTUP_EXPENSE",
  "PAYMENT_PROCESSING_FEE",
];
/** Excluded from revenue and expense totals. */
export const NON_OPERATING_TYPES: AccountingTransactionType[] = [
  "TRANSFER",
  "OWNER_CONTRIBUTION",
  "OWNER_DISTRIBUTION",
  "LOAN_PAYMENT",
  "REIMBURSEMENT",
];

const OWNERSHIP: OwnershipContext[] = ["UNASSIGNED", "PRE_FORMATION", "PERSONAL_HISTORICAL", "ENTITY"];
const REVIEW: TransactionReviewStatus[] = ["UNREVIEWED", "NEEDS_REVIEW", "REVIEWED", "QUESTION"];
const RECONCILIATION: ReconciliationStatus[] = ["UNRECONCILED", "RECONCILED", "DISPUTED"];

function text(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

export function parseTransactionType(value: unknown): AccountingTransactionType {
  if (typeof value === "string" && (TRANSACTION_TYPES as string[]).includes(value)) return value as AccountingTransactionType;
  throw new BusinessRuleError("Unknown transaction type.");
}

export function parseOwnershipContext(value: unknown, fallback: OwnershipContext = "UNASSIGNED"): OwnershipContext {
  if (typeof value === "string" && (OWNERSHIP as string[]).includes(value)) return value as OwnershipContext;
  return fallback;
}

/**
 * Decide whether a transaction adds to financial totals.
 * A transaction linked to an existing payment or expense duplicates that record,
 * so it is excluded. A transaction linked only to an invoice is the cash receipt
 * for that invoice and is counted as cash, while the invoice remains billed revenue.
 */
export function countsTowardTotals(link: { paymentId?: string | null; expenseId?: string | null }): boolean {
  return !link.paymentId && !link.expenseId;
}

export async function validateLinks(input: {
  invoiceId?: string | null;
  paymentId?: string | null;
  expenseId?: string | null;
  excludeTransactionId?: string;
}) {
  if (input.invoiceId) {
    const invoice = await prisma.studioInvoice.findUnique({ where: { id: input.invoiceId }, select: { id: true } });
    if (!invoice) throw new BusinessRuleError("Linked invoice was not found.");
  }
  if (input.paymentId) {
    const payment = await prisma.studioPayment.findUnique({ where: { id: input.paymentId }, select: { id: true } });
    if (!payment) throw new BusinessRuleError("Linked payment was not found.");
    const duplicate = await prisma.accountingTransaction.findFirst({
      where: { paymentId: input.paymentId, ...(input.excludeTransactionId ? { id: { not: input.excludeTransactionId } } : {}) },
      select: { id: true },
    });
    if (duplicate) throw new BusinessRuleError("This payment is already linked to another transaction.");
  }
  if (input.expenseId) {
    const expense = await prisma.studioExpense.findUnique({ where: { id: input.expenseId }, select: { id: true } });
    if (!expense) throw new BusinessRuleError("Linked expense was not found.");
    const duplicate = await prisma.accountingTransaction.findFirst({
      where: { expenseId: input.expenseId, ...(input.excludeTransactionId ? { id: { not: input.excludeTransactionId } } : {}) },
      select: { id: true },
    });
    if (duplicate) throw new BusinessRuleError("This expense is already linked to another transaction.");
  }
}

export async function createTransaction(input: Record<string, unknown>) {
  const type = parseTransactionType(input.type);
  let transactionDate: Date;
  let amount: Prisma.Decimal;
  try {
    transactionDate = parseStrictDate(input.transactionDate);
    amount = parseAmount(input.amount);
  } catch (e) {
    throw new BusinessRuleError(e instanceof Error ? e.message : "Invalid transaction.");
  }
  if (amount.lte(0)) throw new BusinessRuleError("Amount must be greater than zero.");

  const invoiceId = text(input.invoiceId, 64);
  const paymentId = text(input.paymentId, 64);
  const expenseId = text(input.expenseId, 64);
  await validateLinks({ invoiceId, paymentId, expenseId });

  const legalEntityId = text(input.legalEntityId, 64);
  let ownershipContext = parseOwnershipContext(input.ownershipContext);
  if (!input.ownershipContext) {
    ownershipContext = legalEntityId ? "ENTITY" : "UNASSIGNED";
  }
  if (ownershipContext === "ENTITY" && !legalEntityId) {
    throw new BusinessRuleError("Entity ownership requires a legal entity.");
  }

  const taxRaw = text(input.taxAmount, 40);
  let taxAmount: Prisma.Decimal | null = null;
  if (taxRaw) {
    try {
      taxAmount = parseAmount(taxRaw);
    } catch (e) {
      throw new BusinessRuleError(e instanceof Error ? `Tax amount: ${e.message}` : "Invalid tax amount.");
    }
  }

  return prisma.accountingTransaction.create({
    data: {
      transactionDate,
      amount,
      currency: text(input.currency, 3)?.toUpperCase() ?? "USD",
      type,
      financialAccountId: text(input.financialAccountId, 64),
      counterparty: text(input.counterparty),
      legalEntityId,
      brandId: text(input.brandId, 64),
      projectId: text(input.projectId, 64),
      invoiceId,
      paymentId,
      expenseId,
      categoryId: text(input.categoryId, 64),
      businessPurpose: text(input.businessPurpose, 2000),
      taxAmount,
      reviewStatus: (REVIEW as string[]).includes(String(input.reviewStatus))
        ? (input.reviewStatus as TransactionReviewStatus)
        : "UNREVIEWED",
      reconciliationStatus: (RECONCILIATION as string[]).includes(String(input.reconciliationStatus))
        ? (input.reconciliationStatus as ReconciliationStatus)
        : "UNRECONCILED",
      importSource: text(input.importSource, 40) ?? "MANUAL",
      ownershipContext,
      provenanceNote: text(input.provenanceNote, 2000),
      countsTowardTotals: countsTowardTotals({ paymentId, expenseId }),
      classificationQuestion: text(input.classificationQuestion, 2000),
      notes: text(input.notes, 4000),
    },
  });
}

export async function updateTransactionReview(
  id: string,
  input: { reviewStatus?: unknown; reconciliationStatus?: unknown; categoryId?: unknown; classificationQuestion?: unknown }
) {
  const data: Prisma.AccountingTransactionUpdateInput = {};
  if (typeof input.reviewStatus === "string" && (REVIEW as string[]).includes(input.reviewStatus)) {
    data.reviewStatus = input.reviewStatus as TransactionReviewStatus;
  }
  if (typeof input.reconciliationStatus === "string" && (RECONCILIATION as string[]).includes(input.reconciliationStatus)) {
    data.reconciliationStatus = input.reconciliationStatus as ReconciliationStatus;
  }
  if ("categoryId" in input) {
    const categoryId = text(input.categoryId, 64);
    data.category = categoryId ? { connect: { id: categoryId } } : { disconnect: true };
  }
  if ("classificationQuestion" in input) data.classificationQuestion = text(input.classificationQuestion, 2000);
  return prisma.accountingTransaction.update({ where: { id }, data });
}

export type SummaryInput = {
  transactions: Array<{
    type: AccountingTransactionType;
    amount: Prisma.Decimal;
    countsTowardTotals: boolean;
    categoryId: string | null;
    reviewStatus: TransactionReviewStatus;
    reconciliationStatus: ReconciliationStatus;
    receiptCount: number;
  }>;
  invoices: Array<{ total: Prisma.Decimal; balanceRemaining: Prisma.Decimal; status: string }>;
  payments: Array<{ amount: Prisma.Decimal; recordStatus: string }>;
  expenses: Array<{ amount: Prisma.Decimal; category: string; hasReceipt: boolean }>;
};

export type FinancialSummary = {
  hasRecords: boolean;
  invoicedRevenue: Prisma.Decimal;
  outstandingInvoices: Prisma.Decimal;
  paymentsReceived: Prisma.Decimal;
  recordedRevenue: Prisma.Decimal;
  recordedExpenses: Prisma.Decimal;
  cashReceipts: Prisma.Decimal;
  refunds: Prisma.Decimal;
  ownerContributions: Prisma.Decimal;
  missingReceipts: number;
  uncategorized: number;
  unreconciled: number;
  pendingReview: number;
};

export function computeFinancialSummary(input: SummaryInput): FinancialSummary {
  const counted = input.transactions.filter((t) => t.countsTowardTotals);
  const txRevenue = sumMoney(counted.filter((t) => REVENUE_TYPES.includes(t.type)).map((t) => t.amount));
  const txExpenses = sumMoney(counted.filter((t) => EXPENSE_TYPES.includes(t.type)).map((t) => t.amount));
  const refunds = sumMoney(counted.filter((t) => t.type === "REFUND").map((t) => t.amount));
  const ownerContributions = sumMoney(
    input.transactions.filter((t) => t.type === "OWNER_CONTRIBUTION").map((t) => t.amount)
  );

  const billableInvoices = input.invoices.filter((i) => !["DRAFT", "VOID", "CANCELED"].includes(i.status));
  const invoicedRevenue = sumMoney(billableInvoices.map((i) => i.total));
  const outstandingInvoices = sumMoney(billableInvoices.map((i) => i.balanceRemaining));
  const completedPayments = input.payments.filter((p) => p.recordStatus === "COMPLETED");
  const paymentsReceived = sumMoney(completedPayments.map((p) => p.amount));
  const legacyExpenses = sumMoney(input.expenses.map((e) => e.amount));

  const missingReceipts =
    counted.filter((t) => EXPENSE_TYPES.includes(t.type) && t.receiptCount === 0).length +
    input.expenses.filter((e) => !e.hasReceipt).length;
  const uncategorized =
    counted.filter((t) => EXPENSE_TYPES.includes(t.type) && !t.categoryId).length +
    input.expenses.filter((e) => !e.category.trim()).length;
  const unreconciled = input.transactions.filter((t) => t.reconciliationStatus !== "RECONCILED").length;
  const pendingReview = input.transactions.filter((t) => t.reviewStatus === "NEEDS_REVIEW" || t.reviewStatus === "QUESTION").length;

  const hasRecords =
    input.transactions.length + input.invoices.length + input.payments.length + input.expenses.length > 0;

  return {
    hasRecords,
    invoicedRevenue,
    outstandingInvoices,
    paymentsReceived,
    recordedRevenue: txRevenue.plus(paymentsReceived).minus(refunds),
    recordedExpenses: txExpenses.plus(legacyExpenses),
    cashReceipts: txRevenue.plus(paymentsReceived),
    refunds,
    ownerContributions: ownerContributions.equals(ZERO) ? ZERO : ownerContributions,
    missingReceipts,
    uncategorized,
    unreconciled,
    pendingReview,
  };
}

export type SummaryFilters = {
  legalEntityId?: string | null;
  brandId?: string | null;
  from?: Date | null;
  to?: Date | null;
  scopeFilter?: Record<string, unknown>;
  legacyScopeFilter?: Record<string, unknown>;
};

export async function loadFinancialSummary(filters: SummaryFilters): Promise<FinancialSummary> {
  const dateFilter = filters.from || filters.to ? { gte: filters.from ?? undefined, lte: filters.to ?? undefined } : undefined;
  const txWhere: Prisma.AccountingTransactionWhereInput = {
    AND: [
      filters.scopeFilter ?? {},
      filters.legalEntityId ? { legalEntityId: filters.legalEntityId } : {},
      filters.brandId ? { brandId: filters.brandId } : {},
      dateFilter ? { transactionDate: dateFilter } : {},
    ],
  };
  const legacyWhere = {
    AND: [
      filters.legacyScopeFilter ?? {},
      filters.legalEntityId ? { legalEntityId: filters.legalEntityId } : {},
      filters.brandId ? { businessBrandId: filters.brandId } : {},
    ],
  };

  const [transactions, invoices, payments, expenses] = await Promise.all([
    prisma.accountingTransaction.findMany({
      where: txWhere,
      select: {
        type: true,
        amount: true,
        countsTowardTotals: true,
        categoryId: true,
        reviewStatus: true,
        reconciliationStatus: true,
        _count: { select: { documents: { where: { storageStatus: "AVAILABLE" } } } },
      },
    }),
    prisma.studioInvoice.findMany({
      where: { AND: [legacyWhere, dateFilter ? { OR: [{ issuedAt: dateFilter }, { issuedAt: null, createdAt: dateFilter }] } : {}] },
      select: { total: true, balanceRemaining: true, status: true },
    }),
    prisma.studioPayment.findMany({
      where: { AND: [legacyWhere, dateFilter ? { date: dateFilter } : {}] },
      select: { amount: true, recordStatus: true },
    }),
    prisma.studioExpense.findMany({
      where: { AND: [legacyWhere, dateFilter ? { date: dateFilter } : {}] },
      select: {
        amount: true,
        category: true,
        receiptKey: true,
        receiptPath: true,
        _count: { select: { accountingReceipts: true } },
      },
    }),
  ]);

  return computeFinancialSummary({
    transactions: transactions.map((t) => ({ ...t, receiptCount: t._count.documents })),
    invoices,
    payments,
    expenses: expenses.map((e) => ({
      amount: e.amount,
      category: e.category,
      hasReceipt: Boolean(e.receiptKey || e.receiptPath || e._count.accountingReceipts > 0),
    })),
  });
}
