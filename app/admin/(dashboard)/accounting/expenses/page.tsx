import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { createCategoryAction, seedDemoAction } from "@/lib/business-accounting/actions";
import { LegacyAssignment } from "@/components/business-accounting/LegacyAssignment";
import { loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Table, Td } from "@/components/business-accounting/ui";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses · Accounting · Admin", robots: { index: false, follow: false } };
const RETURN = "/admin/accounting/expenses";

export default async function AccountingExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [options, expenses, categories, txExpenses] = await Promise.all([
    loadScopeOptions(),
    prisma.studioExpense.findMany({
      orderBy: { date: "desc" },
      take: 200,
      include: { _count: { select: { accountingReceipts: true } } },
    }),
    prisma.expenseCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.accountingTransaction.groupBy({
      by: ["categoryId"],
      where: { type: { in: ["EXPENSE", "EQUIPMENT_PURCHASE", "STARTUP_EXPENSE", "PAYMENT_PROCESSING_FEE"] }, countsTowardTotals: true },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);
  const byCategory = new Map(txExpenses.map((t) => [t.categoryId, t]));
  return (
    <>
      <PageHeader
        title="Expenses and categories"
        description="Categories are bookkeeping labels. They do not determine whether an expense is tax deductible. Your accountant can recommend classification changes."
        actions={
          <Link href="/studio/finance" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
            Add expenses in Studio finance
          </Link>
        }
      />
      <Flash searchParams={sp} />
      <Card title="Expense categories">
        {categories.length === 0 ? (
          <EmptyState title="No categories yet">
            <form action={seedDemoAction}>
              <input type="hidden" name="returnTo" value={RETURN} />
              <button className={buttonClass} type="submit">
                Add the initial category list
              </button>
            </form>
          </EmptyState>
        ) : (
          <Table headers={["Category", "Transactions", "Total", "Accountant recommendation", "Status"]}>
            {categories.map((c) => {
              const agg = byCategory.get(c.id);
              return (
                <tr key={c.id}>
                  <Td>{c.name}</Td>
                  <Td>{agg?._count._all ?? 0}</Td>
                  <Td className="tabular-nums">{agg?._sum.amount ? formatMoney(agg._sum.amount) : "—"}</Td>
                  <Td>{c.accountantRecommendation ?? "—"}</Td>
                  <Td>{c.isActive ? "Active" : "Inactive"}</Td>
                </tr>
              );
            })}
            {byCategory.get(null) ? (
              <tr>
                <Td>Uncategorized</Td>
                <Td>{byCategory.get(null)?._count._all}</Td>
                <Td className="tabular-nums">{formatMoney(byCategory.get(null)?._sum.amount ?? 0)}</Td>
                <Td>—</Td>
                <Td>—</Td>
              </tr>
            ) : null}
          </Table>
        )}
        <form action={createCategoryAction} className="mt-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="returnTo" value={RETURN} />
          <Field label="New category">
            <input name="name" required className={inputClass} />
          </Field>
          <button className={buttonClass} type="submit">
            Add category
          </button>
        </form>
      </Card>

      <Card title="Studio expenses">
        {expenses.length === 0 ? (
          <EmptyState title="No studio expenses recorded" />
        ) : (
          <Table headers={["Date", "Title", "Vendor", "Category", "Receipt", "Amount", "Assignment"]}>
            {expenses.map((e) => (
              <tr key={e.id}>
                <Td>{isoDate(e.date)}</Td>
                <Td>{e.title ?? e.description ?? "—"}</Td>
                <Td>{e.vendor ?? "—"}</Td>
                <Td>{e.category}</Td>
                <Td>{e.receiptKey || e.receiptPath || e._count.accountingReceipts ? "Attached" : <span className="text-amber-100">Missing</span>}</Td>
                <Td className="text-right tabular-nums">{formatMoney(e.amount)}</Td>
                <Td>
                  <LegacyAssignment kind="expense" id={e.id} returnTo={RETURN} legalEntityId={e.legalEntityId} brandId={e.businessBrandId} ownershipContext={e.ownershipContext} entities={options.entities} brands={options.brands} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
