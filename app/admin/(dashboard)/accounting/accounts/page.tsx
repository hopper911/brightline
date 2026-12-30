import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { createAccountAction, reconcileAccountAction } from "@/lib/business-accounting/actions";
import { EntityBrandFields, loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import { labelize } from "@/lib/business-accounting/constants";
import { isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Financial accounts · Accounting · Admin", robots: { index: false, follow: false } };

const types = ["BUSINESS_CHECKING", "BUSINESS_SAVINGS", "CREDIT_CARD", "PAYMENT_PROCESSOR", "LOAN", "OWNER_CONTRIBUTION", "HISTORICAL_PERSONAL"].map((v) => ({ value: v, label: labelize(v) }));

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [options, accounts] = await Promise.all([
    loadScopeOptions(),
    prisma.financialAccount.findMany({
      orderBy: { nickname: "asc" },
      include: { legalEntity: true, brand: true, _count: { select: { transactions: true, documents: true } } },
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Financial accounts"
        description="Account details for bookkeeping. Store only a masked identifier. Online banking credentials, full card numbers, and passwords are never stored. Live bank connections are not enabled."
      />
      <Flash searchParams={sp} />
      <Card title="Accounts">
        {accounts.length === 0 ? (
          <EmptyState title="No financial accounts recorded" />
        ) : (
          <Table headers={["Account", "Institution", "Type", "Entity / brand", "Identifier", "Status", "Transactions", "Statements", "Last reconciled", ""]}>
            {accounts.map((a) => (
              <tr key={a.id}>
                <Td>{a.nickname}</Td>
                <Td>{a.institution ?? "—"}</Td>
                <Td>{labelize(a.accountType)}</Td>
                <Td>{[a.legalEntity?.proposedName, a.brand?.name].filter(Boolean).join(" / ") || "Unassigned"}</Td>
                <Td>{a.maskedIdentifier ?? "—"}</Td>
                <Td>
                  <StatusBadge value={a.status} />
                </Td>
                <Td>
                  <Link href={`/admin/accounting/transactions?account=${a.id}`} className="underline">
                    {a._count.transactions}
                  </Link>
                </Td>
                <Td>
                  <Link href={`/admin/accounting/documents?account=${a.id}&category=BANKING`} className="underline">
                    {a._count.documents}
                  </Link>
                </Td>
                <Td>{isoDate(a.lastReconciledAt) || "—"}</Td>
                <Td>
                  <form action={reconcileAccountAction} className="flex flex-col gap-1">
                    <input type="hidden" name="returnTo" value="/admin/accounting/accounts" />
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="status" value={a.status} />
                    <input name="reconciliationNotes" placeholder="Reconciliation note" defaultValue={a.reconciliationNotes ?? ""} className={`${inputClass} mt-0 text-xs`} />
                    <button className={secondaryButtonClass} type="submit">
                      Mark reconciled today
                    </button>
                  </form>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Add financial account">
        <form action={createAccountAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input type="hidden" name="returnTo" value="/admin/accounting/accounts" />
          <Field label="Nickname">
            <input name="nickname" required className={inputClass} />
          </Field>
          <Field label="Institution">
            <input name="institution" className={inputClass} />
          </Field>
          <Field label="Account type">
            <Select name="accountType" options={types} required placeholder="Choose type" />
          </Field>
          <EntityBrandFields options={options} />
          <Field label="Currency">
            <input name="currency" defaultValue="USD" maxLength={3} className={inputClass} />
          </Field>
          <Field label="Account identifier" hint="Only the last four characters are saved.">
            <input name="identifier" autoComplete="off" className={inputClass} />
          </Field>
          <Field label="Opening date">
            <input type="date" name="openingDate" className={inputClass} />
          </Field>
          <Field label="Notes">
            <input name="notes" className={inputClass} />
          </Field>
          <div className="flex items-end">
            <button className={buttonClass} type="submit">
              Save account
            </button>
          </div>
        </form>
      </Card>
    </>
  );
}
