import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { saveTaxYearAction } from "@/lib/business-accounting/actions";
import { loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, SummaryCard, Table, Td } from "@/components/business-accounting/ui";
import { DOCUMENT_CATEGORY_LABELS, labelize } from "@/lib/business-accounting/constants";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";
import { loadFinancialSummary } from "@/lib/business-accounting/transactions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tax years · Accounting · Admin", robots: { index: false, follow: false } };
const RETURN = "/admin/accounting/taxes";
const statuses = ["NOT_STARTED", "COLLECTING_DOCUMENTS", "UNDER_REVIEW", "MISSING_INFORMATION", "READY_FOR_ACCOUNTANT", "ACCOUNTANT_COMPLETED", "FILED", "ARCHIVED"].map((v) => ({ value: v, label: labelize(v) }));

export default async function TaxYearsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const selectedId = typeof sp.id === "string" ? sp.id : undefined;
  const [options, workspaces, selected] = await Promise.all([
    loadScopeOptions(),
    prisma.taxYearWorkspace.findMany({ orderBy: [{ taxYear: "desc" }], include: { legalEntity: true } }),
    selectedId ? prisma.taxYearWorkspace.findUnique({ where: { id: selectedId }, include: { legalEntity: true } }) : null,
  ]);

  let detail: null | {
    summary: Awaited<ReturnType<typeof loadFinancialSummary>>;
    documents: Awaited<ReturnType<typeof prisma.businessDocument.findMany>>;
    questions: Awaited<ReturnType<typeof prisma.accountantRequest.findMany>>;
    classification: Awaited<ReturnType<typeof prisma.accountingTransaction.findMany>>;
    reconciled: number;
    total: number;
  } = null;
  if (selected) {
    const entityFilter = selected.legalEntityId ? { legalEntityId: selected.legalEntityId } : {};
    const [summary, documents, questions, classification, reconciled, total] = await Promise.all([
      loadFinancialSummary({ legalEntityId: selected.legalEntityId, from: selected.periodStart, to: new Date(selected.periodEnd.getTime() + 86_399_999) }),
      prisma.businessDocument.findMany({
        where: { ...entityFilter, taxYear: selected.taxYear, category: { in: ["TAX_DOCUMENTATION", "PERSONAL_TAX", "BANKING"] }, storageStatus: { not: "ARCHIVED" } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.accountantRequest.findMany({ where: { ...entityFilter, status: { in: ["OPEN", "IN_PROGRESS", "WAITING_ON_OWNER"] } } }),
      prisma.accountingTransaction.findMany({
        where: {
          ...entityFilter,
          transactionDate: { gte: selected.periodStart, lte: new Date(selected.periodEnd.getTime() + 86_399_999) },
          OR: [{ classificationQuestion: { not: null } }, { reviewStatus: { in: ["QUESTION", "NEEDS_REVIEW"] } }, { categoryId: null, type: { in: ["EXPENSE", "EQUIPMENT_PURCHASE", "STARTUP_EXPENSE"] } }],
        },
        take: 50,
      }),
      prisma.accountingTransaction.count({
        where: { ...entityFilter, transactionDate: { gte: selected.periodStart, lte: new Date(selected.periodEnd.getTime() + 86_399_999) }, reconciliationStatus: "RECONCILED" },
      }),
      prisma.accountingTransaction.count({
        where: { ...entityFilter, transactionDate: { gte: selected.periodStart, lte: new Date(selected.periodEnd.getTime() + 86_399_999) } },
      }),
    ]);
    detail = { summary, documents, questions, classification, reconciled, total };
  }

  return (
    <>
      <PageHeader
        title="Tax year workspaces"
        description="Organize records for each tax year and prepare them for your accountant. This workspace does not calculate taxes, determine liability, or file returns."
      />
      <Flash searchParams={sp} />
      <Card title="Tax years">
        {workspaces.length === 0 ? (
          <EmptyState title="No tax year workspaces" />
        ) : (
          <Table headers={["Tax year", "Entity", "Period", "Accounting method", "Status", ""]}>
            {workspaces.map((w) => (
              <tr key={w.id}>
                <Td>{w.taxYear}</Td>
                <Td>{w.legalEntity ? w.legalEntity.verifiedLegalName ?? w.legalEntity.proposedName : "Pre-formation / unassigned"}</Td>
                <Td>
                  {isoDate(w.periodStart)} – {isoDate(w.periodEnd)}
                </Td>
                <Td>{labelize(w.accountingMethodStatus)}</Td>
                <Td>
                  <StatusBadge value={w.status} />
                </Td>
                <Td>
                  <Link href={`${RETURN}?id=${w.id}`} className="text-xs underline">
                    Open
                  </Link>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {selected && detail ? (
        <Card title={`Tax year ${selected.taxYear} · ${selected.legalEntity ? selected.legalEntity.verifiedLegalName ?? selected.legalEntity.proposedName : "Pre-formation / unassigned"}`}>
          {detail.summary.hasRecords ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SummaryCard label="Recorded revenue" value={formatMoney(detail.summary.recordedRevenue)} />
              <SummaryCard label="Invoiced revenue" value={formatMoney(detail.summary.invoicedRevenue)} />
              <SummaryCard label="Recorded expenses" value={formatMoney(detail.summary.recordedExpenses)} />
              <SummaryCard label="Reconciliation" value={`${detail.reconciled} / ${detail.total}`} hint="Transactions reconciled" />
              <SummaryCard label="Missing receipts" value={detail.summary.missingReceipts} />
            </div>
          ) : (
            <EmptyState title="No financial records in this period" />
          )}
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <div>
              <h3 className="mb-2 text-xs uppercase tracking-wider text-white/50">Tax documents, returns, and statements</h3>
              {detail.documents.length === 0 ? (
                <p className="text-sm text-white/50">
                  None uploaded.{" "}
                  <Link href={`/admin/accounting/documents?category=TAX_DOCUMENTATION&taxYear=${selected.taxYear}`} className="underline">
                    Upload
                  </Link>
                </p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {detail.documents.map((d) => (
                    <li key={d.id}>
                      <a href={`/api/admin/accounting/documents/${d.id}/download`} className="underline">
                        {d.title}
                      </a>{" "}
                      <span className="text-xs text-white/40">{DOCUMENT_CATEGORY_LABELS[d.category]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs uppercase tracking-wider text-white/50">Accountant questions</h3>
              {detail.questions.length === 0 ? <p className="text-sm text-white/50">No open questions.</p> : (
                <ul className="space-y-1 text-sm">
                  {detail.questions.map((q) => (
                    <li key={q.id}>{q.title}</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs uppercase tracking-wider text-white/50">Open classification issues</h3>
              {detail.classification.length === 0 ? <p className="text-sm text-white/50">None.</p> : (
                <ul className="space-y-1 text-sm">
                  {detail.classification.map((t) => (
                    <li key={t.id}>
                      {isoDate(t.transactionDate)} · {t.counterparty ?? "—"} · {formatMoney(t.amount)}
                      {t.classificationQuestion ? <span className="block text-xs text-white/45">{t.classificationQuestion}</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>
      ) : null}

      <Card title={selected ? "Update tax year workspace" : "Create tax year workspace"}>
        <form action={saveTaxYearAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input type="hidden" name="returnTo" value={selected ? `${RETURN}?id=${selected.id}` : RETURN} />
          {selected ? <input type="hidden" name="id" value={selected.id} /> : null}
          <Field label="Legal entity" hint="Leave unassigned for pre-formation years.">
            <Select name="legalEntityId" options={options.entities} defaultValue={selected?.legalEntityId} placeholder="Pre-formation / unassigned" />
          </Field>
          <Field label="Tax year">
            <input name="taxYear" inputMode="numeric" required defaultValue={selected?.taxYear ?? ""} className={inputClass} />
          </Field>
          <Field label="Period start">
            <input type="date" name="periodStart" defaultValue={isoDate(selected?.periodStart)} className={inputClass} />
          </Field>
          <Field label="Period end">
            <input type="date" name="periodEnd" defaultValue={isoDate(selected?.periodEnd)} className={inputClass} />
          </Field>
          <Field label="Accounting method status">
            <input name="accountingMethodStatus" defaultValue={selected?.accountingMethodStatus ?? "UNDETERMINED"} className={inputClass} />
          </Field>
          <Field label="Preparation status">
            <Select name="status" options={statuses} defaultValue={selected?.status ?? "NOT_STARTED"} />
          </Field>
          <Field label="Filing confirmation" hint="Required before status can be Filed.">
            <input name="filingConfirmation" defaultValue={selected?.filingConfirmation ?? ""} className={inputClass} />
          </Field>
          <Field label="Accountant-provided report notes">
            <textarea name="accountantReportNotes" defaultValue={selected?.accountantReportNotes ?? ""} className={inputClass} rows={2} />
          </Field>
          <Field label="Notes">
            <textarea name="notes" defaultValue={selected?.notes ?? ""} className={inputClass} rows={2} />
          </Field>
          <div className="flex items-end">
            <button className={buttonClass} type="submit">
              Save tax year
            </button>
          </div>
        </form>
      </Card>
    </>
  );
}
