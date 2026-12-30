import { ExportPackageForm } from "@/components/business-accounting/ExportPackageForm";
import { Flash, PageHeader } from "@/components/business-accounting/ui";
import type { AccountantScope } from "@/lib/business-accounting/access";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports · Accounting · Admin", robots: { index: false, follow: false } };

const ownerScope: AccountantScope = {
  kind: "owner",
  accountantId: null,
  unrestricted: true,
  entityIds: [],
  brandIds: [],
  includeUnassigned: true,
  hasGrants: false,
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        title="Reports and accountant handoff"
        description="Generate a package with the business profile, registrations, registers, documents, missing-document report, open questions, and an export manifest."
        actions={
          <>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download endpoint */}
            <a href="/api/accountant/export/transactions" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
              Ledger CSV
            </a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download endpoint */}
            <a href="/api/accountant/export/invoices" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
              Invoices CSV
            </a>
          </>
        }
      />
      <Flash searchParams={sp} />
      <ExportPackageForm
        returnTo="/admin/accounting/reports"
        scope={ownerScope}
        downloadBase="/api/admin/accounting/exports"
        packageId={typeof sp.package === "string" ? sp.package : undefined}
      />
    </>
  );
}
