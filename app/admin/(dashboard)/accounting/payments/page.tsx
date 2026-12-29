import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { LegacyAssignment } from "@/components/business-accounting/LegacyAssignment";
import { loadScopeOptions } from "@/components/business-accounting/selectors";
import { Card, EmptyState, Flash, PageHeader, StatusBadge, Table, Td } from "@/components/business-accounting/ui";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payments · Accounting · Admin", robots: { index: false, follow: false } };
const RETURN = "/admin/accounting/payments";

export default async function AccountingPaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [options, payments] = await Promise.all([
    loadScopeOptions(),
    prisma.studioPayment.findMany({
      orderBy: { date: "desc" },
      take: 200,
      include: { project: { select: { title: true, client: true } }, invoice: { select: { invoiceNumber: true } } },
    }),
  ]);
  return (
    <>
      <PageHeader
        title="Payment register"
        description="Payments recorded in Studio OS. Completed payments count as cash received."
        actions={
          <Link href="/studio/finance" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
            Open Studio finance
          </Link>
        }
      />
      <Flash searchParams={sp} />
      <Card>
        {payments.length === 0 ? (
          <EmptyState title="No payments recorded" />
        ) : (
          <Table headers={["Date", "Project", "Client", "Invoice", "Type", "Status", "Method", "Amount", "Assignment"]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{isoDate(p.date)}</Td>
                <Td>{p.project.title}</Td>
                <Td>{p.project.client}</Td>
                <Td>{p.invoice?.invoiceNumber ?? "—"}</Td>
                <Td>{p.type}</Td>
                <Td>
                  <StatusBadge value={p.recordStatus} />
                </Td>
                <Td>{p.paymentMethod ?? "—"}</Td>
                <Td className="text-right tabular-nums">{formatMoney(p.amount)}</Td>
                <Td>
                  <LegacyAssignment kind="payment" id={p.id} returnTo={RETURN} legalEntityId={p.legalEntityId} brandId={p.businessBrandId} ownershipContext={p.ownershipContext} entities={options.entities} brands={options.brands} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
