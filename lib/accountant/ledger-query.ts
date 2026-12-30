import type { PrismaClient } from "@prisma/client";
import { accountingTransactionToRow, adjustmentToRow, expenseToRow, paymentToRow, type UnifiedLedgerRow } from "@/lib/accountant/ledger";
import type { AccountantScope } from "@/lib/business-accounting/access";
import { scopeWhere } from "@/lib/business-accounting/access";

export type LedgerDateFilter = { from?: Date | null; to?: Date | null };

function scoped(dateWhere: Record<string, unknown>, scope?: AccountantScope) {
  if (!scope) return dateWhere;
  return { AND: [dateWhere, scopeWhere(scope, "businessBrandId")] };
}

function paymentWhere(d: LedgerDateFilter) {
  if (!d.from && !d.to) return {};
  return {
    date: {
      ...(d.from ? { gte: d.from } : {}),
      ...(d.to ? { lte: d.to } : {}),
    },
  };
}

function expenseWhere(d: LedgerDateFilter) {
  if (!d.from && !d.to) return {};
  return {
    date: {
      ...(d.from ? { gte: d.from } : {}),
      ...(d.to ? { lte: d.to } : {}),
    },
  };
}

function adjustmentWhere(d: LedgerDateFilter) {
  if (!d.from && !d.to) return {};
  return {
    transactionDate: {
      ...(d.from ? { gte: d.from } : {}),
      ...(d.to ? { lte: d.to } : {}),
    },
  };
}

export async function loadUnifiedLedger(
  prisma: PrismaClient,
  d: LedgerDateFilter,
  scope?: AccountantScope
): Promise<UnifiedLedgerRow[]> {
  const [payments, expenses, adjustments, transactions] = await Promise.all([
    prisma.studioPayment.findMany({
      where: scoped(paymentWhere(d), scope) as never,
      include: {
        project: { select: { title: true, client: true } },
        invoice: { select: { invoiceNumber: true } },
      },
    }),
    prisma.studioExpense.findMany({
      where: scoped(expenseWhere(d), scope) as never,
      include: {
        project: { select: { title: true, client: true } },
        studioClient: { select: { companyName: true } },
      },
    }),
    prisma.accountingLedgerAdjustment.findMany({
      where: scoped(adjustmentWhere(d), scope) as never,
      include: {
        studioProject: { select: { title: true, client: true } },
        studioClient: { select: { companyName: true } },
      },
    }),
    prisma.accountingTransaction.findMany({
      where: scope
        ? ({ AND: [adjustmentWhere(d), scopeWhere(scope, "brandId")] } as never)
        : (adjustmentWhere(d) as never),
      include: { category: { select: { name: true } } },
    }),
  ]);

  const rows: UnifiedLedgerRow[] = [
    ...payments.map(paymentToRow),
    ...expenses.map(expenseToRow),
    ...adjustments.map(adjustmentToRow),
    ...transactions.map(accountingTransactionToRow),
  ];
  rows.sort((a, b) => b.transactionDate.getTime() - a.transactionDate.getTime());
  return rows;
}
