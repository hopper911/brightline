import { redirect } from "next/navigation";
import { getAccountantPortalContext } from "@/lib/accountant/auth";
import { loadAccountantScope } from "@/lib/business-accounting/access";
import { ExportPackageForm } from "@/components/business-accounting/ExportPackageForm";
import { Flash, PageHeader } from "@/components/business-accounting/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accountant packages · Accountant", robots: { index: false, follow: false } };

export default async function AccountantPackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await getAccountantPortalContext();
  if (!ctx) redirect("/accountant/login");
  if (!ctx.permissions.canExportReports) redirect("/accountant");
  const sp = await searchParams;
  const scope = await loadAccountantScope(ctx);
  return (
    <div className="space-y-6">
      <PageHeader title="Accountant packages" description="Generate a private ZIP with CSV records, a document index, included documents, and a manifest for the businesses in your access." />
      <Flash searchParams={sp} />
      <ExportPackageForm
        returnTo="/accountant/packages"
        scope={scope}
        downloadBase="/api/accountant/business-exports"
        packageId={typeof sp.package === "string" ? sp.package : undefined}
      />
    </div>
  );
}
