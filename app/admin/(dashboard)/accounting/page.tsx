import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { loadScopeOptions, ScopeFilterForm, yearRange } from "@/components/business-accounting/selectors";
import { Card, EmptyState, PageHeader, StatusBadge, SummaryCard, Table, Td, Flash } from "@/components/business-accounting/ui";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";
import { loadFinancialSummary } from "@/lib/business-accounting/transactions";
import { isRegistrationOverdue } from "@/lib/business-accounting/registrations";
import { labelize } from "@/lib/business-accounting/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accounting & Compliance · Admin", robots: { index: false, follow: false } };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function AccountingOverviewPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const entity = one(sp.entity);
  const brand = one(sp.brand);
  const year = one(sp.year);
  const range = yearRange(year);
  const options = await loadScopeOptions();

  const entityWhere = entity ? { legalEntityId: entity } : {};
  const [summary, checklist, registrations, obligations, requests, recentTransactions, recentDocuments, brands, entities] = await Promise.all([
    loadFinancialSummary({ legalEntityId: entity, brandId: brand, from: range.from, to: range.to }),
    prisma.formationChecklistItem.findMany({ where: { ...(entity ? { legalEntityId: entity } : {}), ...(brand ? { brandId: brand } : {}) } }),
    prisma.businessRegistration.findMany({ where: { ...entityWhere, ...(brand ? { brandId: brand } : {}) } }),
    prisma.complianceObligation.findMany({
      where: { ...entityWhere, ...(brand ? { brandId: brand } : {}), status: { in: ["OPEN", "IN_PROGRESS", "AWAITING_PROFESSIONAL_REVIEW"] } },
      orderBy: { dueDate: "asc" },
      take: 8,
    }),
    prisma.accountantRequest.findMany({
      where: { ...entityWhere, ...(brand ? { brandId: brand } : {}), status: { in: ["OPEN", "IN_PROGRESS", "WAITING_ON_OWNER"] } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.accountingTransaction.findMany({
      where: { ...entityWhere, ...(brand ? { brandId: brand } : {}) },
      orderBy: { transactionDate: "desc" },
      take: 8,
      include: { category: { select: { name: true } } },
    }),
    prisma.businessDocument.findMany({
      where: { ...entityWhere, ...(brand ? { brandId: brand } : {}), storageStatus: { not: "ARCHIVED" } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.businessBrand.count(),
    prisma.legalEntity.count(),
  ]);

  const applicable = checklist.filter((c) => c.applicability !== "NOT_APPLICABLE");
  const completed = applicable.filter((c) => c.status === "COMPLETED").length;
  const now = new Date();
  const overdueRegistrations = registrations.filter((r) => isRegistrationOverdue(r, now));
  const soon = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const overdueObligations = obligations.filter((o) => o.dueDate && o.dueDate < now);

  return (
    <>
      <PageHeader
        title="Business overview"
        description="Provisional bookkeeping summary from recorded data. These figures are not audited or CPA-certified financial statements."
        actions={
          <>
            <Link href="/admin/accounting/businesses" className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm text-white hover:bg-white/15">
              Business profiles
            </Link>
            <Link href="/admin/accounting/reports" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
              Accountant package
            </Link>
          </>
        }
      />
      <Flash searchParams={sp} />
      <ScopeFilterForm options={options} entity={entity} brand={brand} year={year} />

      {brands === 0 && entities === 0 ? (
        <EmptyState title="No business profiles yet">
          <Link href="/admin/accounting/businesses" className="underline">
            Add the MiroTech Solutions and Bright Line Photography brand profiles
          </Link>{" "}
          to begin.
        </EmptyState>
      ) : null}

      {summary.hasRecords ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard label="Recorded revenue" value={formatMoney(summary.recordedRevenue)} hint="Cash income and completed payments, less refunds" />
          <SummaryCard label="Invoiced revenue" value={formatMoney(summary.invoicedRevenue)} hint="Issued invoices, excluding drafts and voided invoices" />
          <SummaryCard label="Cash receipts" value={formatMoney(summary.cashReceipts)} hint="Income transactions and completed payments" />
          <SummaryCard label="Recorded expenses" value={formatMoney(summary.recordedExpenses)} hint="Expense transactions and studio expenses" />
          <SummaryCard label="Outstanding invoices" value={formatMoney(summary.outstandingInvoices)} />
          <SummaryCard label="Payments received" value={formatMoney(summary.paymentsReceived)} />
          <SummaryCard label="Missing receipts" value={summary.missingReceipts} />
          <SummaryCard label="Uncategorized transactions" value={summary.uncategorized} />
          <SummaryCard label="Unreconciled transactions" value={summary.unreconciled} />
          <SummaryCard label="Transactions needing review" value={summary.pendingReview} />
          <SummaryCard label="Pending accountant questions" value={requests.length} />
          <SummaryCard label="Owner contributions" value={formatMoney(summary.ownerContributions)} hint="Excluded from revenue" />
        </div>
      ) : (
        <EmptyState title="No financial records for this selection">
          Totals appear after invoices, payments, expenses, or transactions are recorded or imported.{" "}
          <Link href="/admin/accounting/transactions" className="underline">
            Record or import transactions
          </Link>
          .
        </EmptyState>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Business formation progress">
          {checklist.length === 0 ? (
            <EmptyState title="No formation checklist yet">
              <Link href="/admin/accounting/registrations" className="underline">
                Create a checklist
              </Link>
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-white/75">
                {completed} of {applicable.length} applicable items completed.
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-white/60" style={{ width: `${applicable.length ? Math.round((completed / applicable.length) * 100) : 0}%` }} />
              </div>
              <p className="text-xs text-white/45">
                {checklist.filter((c) => c.applicability === "AWAITING_PROFESSIONAL_REVIEW").length} items are awaiting professional review.
              </p>
            </div>
          )}
          <div className="mt-4 text-sm text-white/60">
            {registrations.length} registration records, {registrations.filter((r) => r.verified).length} verified
            {overdueRegistrations.length ? `, ${overdueRegistrations.length} past renewal or expiration` : ""}.
          </div>
        </Card>

        <Card title="Upcoming compliance deadlines">
          {obligations.length === 0 ? (
            <EmptyState title="No open compliance obligations" />
          ) : (
            <ul className="space-y-2 text-sm">
              {obligations.map((o) => {
                const overdue = Boolean(o.dueDate && o.dueDate < now);
                const upcoming = Boolean(o.dueDate && o.dueDate >= now && o.dueDate <= soon);
                return (
                  <li key={o.id} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2">
                    <span>
                      {o.title}
                      <span className="ml-2 text-xs text-white/40">{o.dueDate ? isoDate(o.dueDate) : "No due date"}</span>
                    </span>
                    {overdue ? <StatusBadge value="OVERDUE" /> : upcoming ? <StatusBadge value="DUE SOON" tone="warn" /> : <StatusBadge value={o.status} />}
                  </li>
                );
              })}
            </ul>
          )}
          {overdueObligations.length ? <p className="mt-3 text-xs text-red-200">{overdueObligations.length} overdue.</p> : null}
          <Link href="/admin/accounting/compliance" className="mt-3 inline-block text-xs text-white/60 underline">
            Open compliance calendar
          </Link>
        </Card>

        <Card title="Accountant requests">
          {requests.length === 0 ? (
            <EmptyState title="No open accountant requests" />
          ) : (
            <ul className="space-y-2 text-sm">
              {requests.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2">
                  <span>
                    {r.title}
                    <span className="ml-2 text-xs text-white/40">{labelize(r.requestType)}</span>
                  </span>
                  <StatusBadge value={r.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent documents">
          {recentDocuments.length === 0 ? (
            <EmptyState title="No documents uploaded" />
          ) : (
            <ul className="space-y-2 text-sm">
              {recentDocuments.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2">
                  <Link href={`/api/admin/accounting/documents/${d.id}/download`} className="hover:underline">
                    {d.title}
                  </Link>
                  <StatusBadge value={d.storageStatus} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Recent transactions">
        {recentTransactions.length === 0 ? (
          <EmptyState title="No transactions recorded" />
        ) : (
          <Table headers={["Date", "Type", "Counterparty", "Category", "Ownership", "Review", "Amount"]}>
            {recentTransactions.map((t) => (
              <tr key={t.id}>
                <Td>{isoDate(t.transactionDate)}</Td>
                <Td>{labelize(t.type)}</Td>
                <Td>{t.counterparty ?? "—"}</Td>
                <Td>{t.category?.name ?? "—"}</Td>
                <Td>{labelize(t.ownershipContext)}</Td>
                <Td>
                  <StatusBadge value={t.reviewStatus} />
                </Td>
                <Td className="text-right tabular-nums">{formatMoney(t.amount, t.currency)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
