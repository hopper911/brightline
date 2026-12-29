import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { invoiceStatusLabel } from "@/lib/accountant/invoice-status";
import { LegacyAssignment } from "@/components/business-accounting/LegacyAssignment";
import { loadScopeOptions } from "@/components/business-accounting/selectors";
import { Card, EmptyState, Flash, PageHeader, Table, Td } from "@/components/business-accounting/ui";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoices · Accounting · Admin", robots: { index: false, follow: false } };
const RETURN = "/admin/accounting/invoices";

export default async function AccountingInvoicesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [options, invoices] = await Promise.all([
    loadScopeOptions(),
    prisma.studioInvoice.findMany({
      orderBy: { invoiceNumber: "desc" },
      take: 200,
      include: { client: { select: { companyName: true } } },
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Invoice register"
        description="Invoices from Studio OS. Invoiced revenue is reported separately from cash receipts. Assign an entity or brand only when you know which business issued the invoice."
        actions={
          <Link href="/studio/invoices" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
            Manage invoices in Studio OS
          </Link>
        }
      />
      <Flash searchParams={sp} />
      <Card>
        {invoices.length === 0 ? (
          <EmptyState title="No invoices recorded" />
        ) : (
          <Table headers={["#", "Client", "Status", "Issued", "Due", "Total", "Paid", "Open", "Assignment"]}>
            {invoices.map((i) => (
              <tr key={i.id}>
                <Td>
                  <Link href={`/studio/invoices/${i.id}`} className="underline">
                    {i.invoiceNumber}
                  </Link>
                </Td>
                <Td>{i.client.companyName}</Td>
                <Td>{invoiceStatusLabel(i.status)}</Td>
                <Td>{isoDate(i.issuedAt) || "—"}</Td>
                <Td>{isoDate(i.dueAt) || "—"}</Td>
                <Td className="text-right tabular-nums">{formatMoney(i.total)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(i.amountPaid)}</Td>
                <Td className="text-right tabular-nums">{formatMoney(i.balanceRemaining)}</Td>
                <Td>
                  <LegacyAssignment kind="invoice" id={i.id} returnTo={RETURN} legalEntityId={i.legalEntityId} brandId={i.businessBrandId} ownershipContext={i.ownershipContext} entities={options.entities} brands={options.brands} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
