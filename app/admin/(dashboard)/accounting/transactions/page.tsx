import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createTransactionAction, reviewTransactionAction, uploadImportAction } from "@/lib/business-accounting/actions";
import { EntityBrandFields, loadScopeOptions, ScopeFilterForm, yearRange } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import { TRANSACTION_TYPE_LABELS, labelize } from "@/lib/business-accounting/constants";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";
import { TRANSACTION_TYPES } from "@/lib/business-accounting/transactions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transactions · Accounting · Admin", robots: { index: false, follow: false } };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const RETURN = "/admin/accounting/transactions";
const typeOptions = TRANSACTION_TYPES.map((v) => ({ value: v, label: TRANSACTION_TYPE_LABELS[v] }));
const ownership = ["UNASSIGNED", "PRE_FORMATION", "PERSONAL_HISTORICAL", "ENTITY"].map((v) => ({ value: v, label: labelize(v) }));
const reviews = ["UNREVIEWED", "NEEDS_REVIEW", "REVIEWED", "QUESTION"].map((v) => ({ value: v, label: labelize(v) }));
const reconciliation = ["UNRECONCILED", "RECONCILED", "DISPUTED"].map((v) => ({ value: v, label: labelize(v) }));

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const entity = one(sp.entity);
  const brand = one(sp.brand);
  const year = one(sp.year);
  const range = yearRange(year);
  const q = one(sp.q);
  const type = one(sp.type);
  const account = one(sp.account);
  const review = one(sp.review);
  const where: Prisma.AccountingTransactionWhereInput = {
    AND: [
      entity ? { legalEntityId: entity } : {},
      brand ? { brandId: brand } : {},
      range.from && range.to ? { transactionDate: { gte: range.from, lte: range.to } } : {},
      type ? { type: type as Prisma.AccountingTransactionWhereInput["type"] } : {},
      account ? { financialAccountId: account } : {},
      review ? { reviewStatus: review as Prisma.AccountingTransactionWhereInput["reviewStatus"] } : {},
      q ? { OR: [{ counterparty: { contains: q, mode: "insensitive" } }, { businessPurpose: { contains: q, mode: "insensitive" } }, { notes: { contains: q, mode: "insensitive" } }] } : {},
    ],
  };
  const [options, transactions, accounts, categories, imports] = await Promise.all([
    loadScopeOptions(),
    prisma.accountingTransaction.findMany({
      where,
      orderBy: { transactionDate: "desc" },
      take: 300,
      include: {
        category: true,
        financialAccount: true,
        legalEntity: true,
        brand: true,
        documents: { select: { id: true, title: true, storageStatus: true } },
      },
    }),
    prisma.financialAccount.findMany({ orderBy: { nickname: "asc" }, select: { id: true, nickname: true } }),
    prisma.expenseCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    prisma.transactionImportBatch.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const accountOptions = accounts.map((a) => ({ value: a.id, label: a.nickname }));
  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Income, expenses, transfers, owner contributions, and other activity. Transactions linked to an existing payment or expense are excluded from totals so the same amount is counted once."
      />
      <Flash searchParams={sp} />
      <ScopeFilterForm options={options} entity={entity} brand={brand} year={year} extra={{ q, type, account, review }} />
      <form method="get" className="grid gap-2 md:grid-cols-5">
        {entity ? <input type="hidden" name="entity" value={entity} /> : null}
        {brand ? <input type="hidden" name="brand" value={brand} /> : null}
        {year ? <input type="hidden" name="year" value={year} /> : null}
        <input name="q" defaultValue={q ?? ""} placeholder="Search vendor, purpose, notes" className={`${inputClass} mt-0`} />
        <Select name="type" options={typeOptions} defaultValue={type} placeholder="Any type" />
        <Select name="account" options={accountOptions} defaultValue={account} placeholder="Any account" />
        <Select name="review" options={reviews} defaultValue={review} placeholder="Any review status" />
        <button className={buttonClass} type="submit">
          Filter
        </button>
      </form>

      <Card title={`Transactions (${transactions.length}${transactions.length === 300 ? ", showing first 300" : ""})`}>
        {transactions.length === 0 ? (
          <EmptyState title="No transactions match this selection" />
        ) : (
          <Table headers={["Date", "Type", "Counterparty", "Account", "Entity / brand", "Category", "Ownership", "Receipts", "Amount", "Review"]}>
            {transactions.map((t) => (
              <tr key={t.id}>
                <Td>{isoDate(t.transactionDate)}</Td>
                <Td>
                  {TRANSACTION_TYPE_LABELS[t.type]}
                  {!t.countsTowardTotals ? <span className="block text-[11px] text-white/40">Linked, excluded from totals</span> : null}
                </Td>
                <Td>
                  {t.counterparty ?? "—"}
                  {t.businessPurpose ? <span className="block text-xs text-white/40">{t.businessPurpose}</span> : null}
                </Td>
                <Td>{t.financialAccount?.nickname ?? "—"}</Td>
                <Td>{[t.legalEntity?.proposedName, t.brand?.name].filter(Boolean).join(" / ") || "Unassigned"}</Td>
                <Td>{t.category?.name ?? "—"}</Td>
                <Td>{labelize(t.ownershipContext)}</Td>
                <Td>
                  {t.documents.filter((d) => d.storageStatus === "AVAILABLE").length ? (
                    t.documents.map((d) => (
                      <a key={d.id} href={`/api/admin/accounting/documents/${d.id}/download`} className="block text-xs underline">
                        {d.title}
                      </a>
                    ))
                  ) : (
                    <Link href={`${"/admin/accounting/documents"}?transaction=${t.id}&category=ACCOUNTING`} className="text-xs text-amber-100 underline">
                      Attach receipt
                    </Link>
                  )}
                </Td>
                <Td className="text-right tabular-nums">{formatMoney(t.amount, t.currency)}</Td>
                <Td>
                  <form action={reviewTransactionAction} className="flex min-w-[180px] flex-col gap-1">
                    <input type="hidden" name="returnTo" value={RETURN} />
                    <input type="hidden" name="id" value={t.id} />
                    <Select name="reviewStatus" options={reviews} defaultValue={t.reviewStatus} />
                    <Select name="reconciliationStatus" options={reconciliation} defaultValue={t.reconciliationStatus} />
                    <Select name="categoryId" options={categoryOptions} defaultValue={t.categoryId} placeholder="Uncategorized" />
                    <input name="classificationQuestion" defaultValue={t.classificationQuestion ?? ""} placeholder="Classification question" className={`${inputClass} mt-0 text-xs`} />
                    <button className={secondaryButtonClass} type="submit">
                      Save review
                    </button>
                  </form>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card title="Record a transaction">
          <form action={createTransactionAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="returnTo" value={RETURN} />
            <Field label="Date">
              <input type="date" name="transactionDate" required className={inputClass} />
            </Field>
            <Field label="Amount">
              <input name="amount" inputMode="decimal" required className={inputClass} />
            </Field>
            <Field label="Type">
              <Select name="type" options={typeOptions} required placeholder="Choose type" />
            </Field>
            <Field label="Source account">
              <Select name="financialAccountId" options={accountOptions} placeholder="None" />
            </Field>
            <Field label="Vendor or customer">
              <input name="counterparty" className={inputClass} />
            </Field>
            <EntityBrandFields options={options} />
            <Field label="Ownership context">
              <Select name="ownershipContext" options={ownership} placeholder="Automatic" />
            </Field>
            <Field label="Category">
              <Select name="categoryId" options={categoryOptions} placeholder="Uncategorized" />
            </Field>
            <Field label="Business purpose">
              <input name="businessPurpose" className={inputClass} />
            </Field>
            <Field label="Tax amount">
              <input name="taxAmount" inputMode="decimal" className={inputClass} />
            </Field>
            <Field label="Linked invoice ID" hint="Optional. The invoice remains billed revenue.">
              <input name="invoiceId" className={inputClass} />
            </Field>
            <Field label="Linked payment ID" hint="Optional. Linking excludes this transaction from totals.">
              <input name="paymentId" className={inputClass} />
            </Field>
            <Field label="Linked expense ID" hint="Optional. Linking excludes this transaction from totals.">
              <input name="expenseId" className={inputClass} />
            </Field>
            <Field label="Project ID">
              <input name="projectId" className={inputClass} />
            </Field>
            <Field label="Notes">
              <input name="notes" className={inputClass} />
            </Field>
            <div className="flex items-end">
              <button className={buttonClass} type="submit">
                Save transaction
              </button>
            </div>
          </form>
        </Card>

        <Card title="Import historical activity">
          <form action={uploadImportAction} className="space-y-3" encType="multipart/form-data">
            <Field label="Source file" hint="CSV files can be mapped and imported. Other statement files are stored privately for reference.">
              <input type="file" name="file" required accept=".csv,.pdf,.xlsx,.txt" className={inputClass} />
            </Field>
            <Field label="Source type">
              <Select
                name="sourceType"
                options={[
                  { value: "CSV", label: "CSV" },
                  { value: "BANK_STATEMENT", label: "Bank statement" },
                  { value: "CREDIT_CARD_STATEMENT", label: "Credit card statement" },
                  { value: "PAYMENT_PROCESSOR", label: "Payment processor records" },
                  { value: "INVOICES", label: "Previously issued invoices" },
                  { value: "RECEIPTS", label: "Historical receipts" },
                ]}
              />
            </Field>
            <Field label="Financial account">
              <Select name="financialAccountId" options={accountOptions} placeholder="None" />
            </Field>
            <Field label="Brand">
              <Select name="brandId" options={options.brands} placeholder="Unassigned" />
            </Field>
            <Field label="Ownership context" hint="Historical activity keeps its original ownership context.">
              <Select name="ownershipContext" options={ownership} defaultValue="PRE_FORMATION" />
            </Field>
            <Field label="Legal entity (only for entity-owned activity)">
              <Select name="legalEntityId" options={options.entities} placeholder="None" />
            </Field>
            <button className={buttonClass} type="submit">
              Upload source file
            </button>
          </form>
          {imports.length ? (
            <ul className="mt-5 space-y-1 border-t border-white/10 pt-3 text-sm">
              {imports.map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <Link href={`/admin/accounting/transactions/import/${b.id}`} className="underline">
                    {b.fileName}
                  </Link>
                  <StatusBadge value={b.status} />
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      </div>
    </>
  );
}
