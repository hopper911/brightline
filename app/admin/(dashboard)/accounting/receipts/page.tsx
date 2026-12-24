import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Card, EmptyState, PageHeader, Table, Td } from "@/components/business-accounting/ui";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receipts · Accounting · Admin", robots: { index: false, follow: false } };

export default async function AccountingReceiptsPage() {
  const [receipts, documents, missingExpenses, missingTransactions] = await Promise.all([
    prisma.accountingReceipt.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { studioExpense: true } }),
    prisma.businessDocument.findMany({
      where: { category: "ACCOUNTING", storageStatus: { not: "ARCHIVED" } },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { transaction: true },
    }),
    prisma.studioExpense.findMany({
      where: { receiptKey: null, receiptPath: null, accountingReceipts: { none: {} } },
      orderBy: { date: "desc" },
      take: 100,
    }),
    prisma.accountingTransaction.findMany({
      where: {
        type: { in: ["EXPENSE", "EQUIPMENT_PURCHASE", "STARTUP_EXPENSE", "PAYMENT_PROCESSING_FEE"] },
        documents: { none: { storageStatus: "AVAILABLE" } },
      },
      orderBy: { transactionDate: "desc" },
      take: 100,
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Receipts"
        description="Receipts uploaded through the accountant portal and accounting documents in the business document vault."
        actions={
          <Link href="/admin/accounting/documents?category=ACCOUNTING" className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm text-white hover:bg-white/15">
            Upload receipt
          </Link>
        }
      />
      <Card title="Missing receipts">
        {missingExpenses.length + missingTransactions.length === 0 ? (
          <EmptyState title="No expenses are missing receipts" />
        ) : (
          <Table headers={["Source", "Date", "Description", "Amount", ""]}>
            {missingTransactions.map((t) => (
              <tr key={t.id}>
                <Td>Transaction</Td>
                <Td>{isoDate(t.transactionDate)}</Td>
                <Td>{t.counterparty ?? t.businessPurpose ?? "—"}</Td>
                <Td className="tabular-nums">{formatMoney(t.amount)}</Td>
                <Td>
                  <Link href={`/admin/accounting/documents?transaction=${t.id}&category=ACCOUNTING`} className="text-xs underline">
                    Attach receipt
                  </Link>
                </Td>
              </tr>
            ))}
            {missingExpenses.map((e) => (
              <tr key={e.id}>
                <Td>Studio expense</Td>
                <Td>{isoDate(e.date)}</Td>
                <Td>{e.title ?? e.vendor ?? e.category}</Td>
                <Td className="tabular-nums">{formatMoney(e.amount)}</Td>
                <Td>
                  <Link href="/accountant/receipts" className="text-xs underline">
                    Upload in accountant portal
                  </Link>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Vault receipts and accounting documents">
          {documents.length === 0 ? (
            <EmptyState title="No accounting documents" />
          ) : (
            <Table headers={["Document", "Transaction", "Uploaded"]}>
              {documents.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <a href={`/api/admin/accounting/documents/${d.id}/download`} className="underline">
                      {d.title}
                    </a>
                  </Td>
                  <Td>{d.transaction ? `${isoDate(d.transaction.transactionDate)} ${d.transaction.counterparty ?? ""}` : "—"}</Td>
                  <Td>{isoDate(d.createdAt)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="Accountant portal receipts">
          {receipts.length === 0 ? (
            <EmptyState title="No portal receipts" />
          ) : (
            <Table headers={["File", "Expense", "Uploaded"]}>
              {receipts.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <a href={`/api/accountant/download?key=${encodeURIComponent(r.r2Key)}`} className="underline">
                      {r.fileName}
                    </a>
                  </Td>
                  <Td>{r.studioExpense ? `${isoDate(r.studioExpense.date)} ${r.studioExpense.title ?? r.studioExpense.category}` : "—"}</Td>
                  <Td>{isoDate(r.createdAt)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
