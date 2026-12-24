import { redirect } from "next/navigation";
import { getAccountantPortalContext } from "@/lib/accountant/auth";
import { prisma } from "@/lib/prisma";
import { loadAccountantScope, scopeWhere } from "@/lib/business-accounting/access";
import { documentScopeWhere } from "@/lib/business-accounting/documents";
import { Card, EmptyState, PageHeader, StatusBadge, Table, Td } from "@/components/business-accounting/ui";
import { labelize } from "@/lib/business-accounting/constants";
import { isoDate } from "@/lib/business-accounting/money";
import { isRegistrationOverdue } from "@/lib/business-accounting/registrations";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registrations · Accountant", robots: { index: false, follow: false } };

export default async function AccountantRegistrationsPage() {
  const ctx = await getAccountantPortalContext();
  if (!ctx) redirect("/accountant/login");
  const scope = await loadAccountantScope(ctx);
  const [registrations, checklist] = await Promise.all([
    prisma.businessRegistration.findMany({
      where: scopeWhere(scope, "brandId", { entityRequired: true }),
      orderBy: [{ renewalDeadline: { sort: "asc", nulls: "last" } }],
      include: {
        legalEntity: { select: { proposedName: true, verifiedLegalName: true } },
        brand: { select: { name: true } },
        documents: {
          where: ctx.permissions.canDownloadDocuments ? documentScopeWhere(scope) : { id: { in: [] } },
          select: { id: true, title: true },
        },
      },
    }),
    prisma.formationChecklistItem.findMany({
      where: scopeWhere(scope, "brandId"),
      orderBy: [{ sortOrder: "asc" }],
      include: { legalEntity: { select: { proposedName: true } }, brand: { select: { name: true } } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Registrations" description="Registration records and formation checklist items within your granted access. Statuses reflect owner records and do not confirm government approval." />
      <Card title="Registration records">
        {registrations.length === 0 ? (
          <EmptyState title="No registration records are available in your access." />
        ) : (
          <Table headers={["Type", "Entity", "Jurisdiction", "Status", "Verified", "Renewal", "Documents"]}>
            {registrations.map((r) => (
              <tr key={r.id} className="border-b border-white/5">
                <Td>{r.registrationType}</Td>
                <Td>{r.legalEntity.verifiedLegalName ?? `${r.legalEntity.proposedName} (proposed)`}{r.brand ? ` · ${r.brand.name}` : ""}</Td>
                <Td>{r.jurisdiction}</Td>
                <Td><StatusBadge value={r.status} /></Td>
                <Td>{r.verified ? "Verified by owner" : "Not verified"}</Td>
                <Td>
                  {isoDate(r.renewalDeadline ?? r.expirationDate) || "—"}
                  {isRegistrationOverdue(r) ? <span className="ml-2 text-xs text-red-200">Overdue</span> : null}
                </Td>
                <Td>
                  {r.documents.length === 0
                    ? "—"
                    : r.documents.map((d) => (
                        <a key={d.id} className="block text-amber-200/90 hover:text-amber-100" href={`/api/accountant/business-documents/${d.id}/download`}>
                          {d.title}
                        </a>
                      ))}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Formation checklist">
        {checklist.length === 0 ? (
          <EmptyState title="No checklist items are available in your access." />
        ) : (
          <Table headers={["Item", "Business", "Applicability", "Status"]}>
            {checklist.map((item) => (
              <tr key={item.id} className="border-b border-white/5">
                <Td>{item.label}</Td>
                <Td>{item.legalEntity?.proposedName ?? item.brand?.name ?? "—"}</Td>
                <Td>{labelize(item.applicability)}</Td>
                <Td><StatusBadge value={item.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
