import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccountantPortalContext } from "@/lib/accountant/auth";
import { prisma } from "@/lib/prisma";
import { loadAccountantScope } from "@/lib/business-accounting/access";
import { documentScopeWhere } from "@/lib/business-accounting/documents";
import { Card, EmptyState, PageHeader, StatusBadge, Table, Td } from "@/components/business-accounting/ui";
import { DOCUMENT_CATEGORY_LABELS, labelize } from "@/lib/business-accounting/constants";
import { isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tax years · Accountant", robots: { index: false, follow: false } };

export default async function AccountantTaxYearsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await getAccountantPortalContext();
  if (!ctx) redirect("/accountant/login");
  const sp = await searchParams;
  const scope = await loadAccountantScope(ctx);

  let entityIds = scope.entityIds;
  if (!scope.unrestricted && scope.brandIds.length > 0) {
    const assignments = await prisma.businessBrandAssignment.findMany({
      where: { brandId: { in: scope.brandIds }, effectiveTo: null },
      select: { legalEntityId: true },
    });
    entityIds = [...new Set([...entityIds, ...assignments.map((a) => a.legalEntityId)])];
  }
  const workspaceWhere = scope.unrestricted
    ? {}
    : {
        OR: [
          ...(entityIds.length ? [{ legalEntityId: { in: entityIds } }] : []),
          ...(scope.includeUnassigned ? [{ legalEntityId: null }] : []),
        ],
      };
  const effectiveWhere =
    !scope.unrestricted && "OR" in workspaceWhere && workspaceWhere.OR?.length === 0 ? { id: { in: [] } } : workspaceWhere;

  const workspaces = await prisma.taxYearWorkspace.findMany({
    where: effectiveWhere,
    orderBy: [{ taxYear: "desc" }],
    include: { legalEntity: { select: { proposedName: true, verifiedLegalName: true } } },
  });
  const selectedId = typeof sp.id === "string" ? sp.id : undefined;
  const selected = selectedId ? workspaces.find((w) => w.id === selectedId) ?? null : null;
  const documents = selected && ctx.permissions.canDownloadDocuments
    ? await prisma.businessDocument.findMany({
        where: {
          AND: [
            documentScopeWhere(scope),
            { taxYear: selected.taxYear },
            selected.legalEntityId ? { OR: [{ legalEntityId: selected.legalEntityId }, { legalEntityId: null }] } : {},
          ],
        },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const obligations = selected
    ? await prisma.complianceObligation.findMany({
        where: {
          AND: [
            scope.unrestricted ? {} : (scopeWhereForCompliance(scope, entityIds) as object),
            { dueDate: { gte: selected.periodStart, lte: new Date(selected.periodEnd.getTime() + 86_399_999) } },
          ],
        },
        orderBy: { dueDate: "asc" },
      })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader title="Tax years" description="Preparation workspaces shared within your access. Figures are organizational records for review and are not tax calculations or filings." />
      <Card title="Workspaces">
        {workspaces.length === 0 ? (
          <EmptyState title="No tax-year workspaces are available in your access." />
        ) : (
          <Table headers={["Tax year", "Entity", "Period", "Accounting method", "Status", ""]}>
            {workspaces.map((w) => (
              <tr key={w.id} className="border-b border-white/5">
                <Td>{w.taxYear}</Td>
                <Td>{w.legalEntity ? w.legalEntity.verifiedLegalName ?? `${w.legalEntity.proposedName} (proposed)` : "Unassigned"}</Td>
                <Td>{isoDate(w.periodStart)} – {isoDate(w.periodEnd)}</Td>
                <Td>{labelize(w.accountingMethodStatus)}</Td>
                <Td><StatusBadge value={w.status} /></Td>
                <Td><Link className="text-amber-200/90 hover:text-amber-100" href={`/accountant/taxes?id=${w.id}`}>Open</Link></Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {selected ? (
        <>
          <Card title={`Tax year ${selected.taxYear}`}>
            <dl className="grid gap-3 text-sm text-white/75 sm:grid-cols-2">
              <div><dt className="text-white/45">Preparation status</dt><dd>{labelize(selected.status)}</dd></div>
              <div><dt className="text-white/45">Filing confirmation</dt><dd>{selected.filingConfirmation || "Not recorded"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-white/45">Accountant notes</dt><dd className="whitespace-pre-wrap">{selected.accountantReportNotes || "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-white/45">Owner notes</dt><dd className="whitespace-pre-wrap">{selected.notes || "—"}</dd></div>
            </dl>
          </Card>
          <Card title="Documents for this tax year">
            {documents.length === 0 ? (
              <EmptyState title="No documents are shared for this tax year." />
            ) : (
              <Table headers={["Title", "Category", "Review", ""]}>
                {documents.map((d) => (
                  <tr key={d.id} className="border-b border-white/5">
                    <Td>{d.title}</Td>
                    <Td>{DOCUMENT_CATEGORY_LABELS[d.category]}</Td>
                    <Td>{labelize(d.reviewStatus)}</Td>
                    <Td><a className="text-amber-200/90 hover:text-amber-100" href={`/api/accountant/business-documents/${d.id}/download`}>Download</a></Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
          <Card title="Compliance obligations in this period">
            {obligations.length === 0 ? (
              <EmptyState title="No compliance obligations fall in this period." />
            ) : (
              <Table headers={["Obligation", "Due", "Status"]}>
                {obligations.map((o) => (
                  <tr key={o.id} className="border-b border-white/5">
                    <Td>{o.title}</Td>
                    <Td>{isoDate(o.dueDate) || "—"}</Td>
                    <Td><StatusBadge value={o.status} /></Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}

function scopeWhereForCompliance(scope: Awaited<ReturnType<typeof loadAccountantScope>>, entityIds: string[]) {
  const alternatives: object[] = [];
  if (entityIds.length) alternatives.push({ legalEntityId: { in: entityIds } });
  if (scope.brandIds.length) alternatives.push({ brandId: { in: scope.brandIds } });
  if (scope.includeUnassigned) alternatives.push({ legalEntityId: null, brandId: null });
  return alternatives.length ? { OR: alternatives } : { id: { in: [] } };
}
