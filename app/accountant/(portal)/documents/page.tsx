import { redirect } from "next/navigation";
import { loadAccountantScope, scopeWhere } from "@/lib/business-accounting/access";
import { getAccountantPortalContext } from "@/lib/accountant/auth";
import { prisma } from "@/lib/prisma";
import { documentScopeWhere } from "@/lib/business-accounting/documents";
import { DOCUMENT_CATEGORY_LABELS, labelize } from "@/lib/business-accounting/constants";
import { uploadDocumentAction } from "@/lib/business-accounting/actions";
import { buttonClass, inputClass } from "@/components/business-accounting/ui";

export const dynamic = "force-dynamic";

export default async function AccountantDocumentsPage() {
  const ctx = await getAccountantPortalContext();
  if (!ctx) redirect("/accountant/login");
  if (!ctx.permissions.canDownloadDocuments) redirect("/accountant");

  const scope = await loadAccountantScope(ctx);
  const businessDocs = await prisma.businessDocument.findMany({
    where: documentScopeWhere(scope),
    orderBy: { createdAt: "desc" },
    take: 150,
    include: { legalEntity: { select: { proposedName: true } }, brand: { select: { name: true } } },
  });

  const docs = await prisma.accountingDocument.findMany({
    where: scopeWhere(scope, "businessBrandId") as never,
    orderBy: { createdAt: "desc" },
    take: 80,
    select: {
      id: true,
      title: true,
      kind: true,
      r2Key: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
      dateRangeStart: true,
      dateRangeEnd: true,
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl text-white">Documents</h1>
        <p className="mt-1 text-sm text-white/55">Generated bundles and persisted CSV reports.</p>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-xl text-white">Business documents</h2>
        <p className="text-sm text-white/55">Documents shared within your granted businesses. Restricted personal tax documents appear only when the owner shares them.</p>
        {ctx.kind === "accountant" && ctx.permissions.canUploadReceipts ? (
          <form action={uploadDocumentAction} className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-4">
            <input type="hidden" name="returnTo" value="/accountant/documents" />
            <input name="title" placeholder="Title" className={inputClass} />
            <select name="category" required className={inputClass} defaultValue="ACCOUNTING">
              {Object.entries(DOCUMENT_CATEGORY_LABELS)
                .filter(([key]) => key !== "PERSONAL_TAX")
                .map(([key, label]) => (
                  <option key={key} value={key} className="bg-neutral-900">{label}</option>
                ))}
            </select>
            <input name="file" type="file" required className={inputClass} />
            <button className={buttonClass} type="submit">Upload document</button>
          </form>
        ) : null}
        {businessDocs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 px-5 py-6 text-center text-sm text-white/50">No business documents are available in your access.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-white/45">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Business</th>
                  <th className="px-4 py-3">Tax year</th>
                  <th className="px-4 py-3">Review</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="text-white/80">
                {businessDocs.map((d) => (
                  <tr key={d.id} className="border-b border-white/5">
                    <td className="px-4 py-3">{d.title}<span className="block text-xs text-white/40">{d.fileName}</span></td>
                    <td className="px-4 py-3 text-xs">{DOCUMENT_CATEGORY_LABELS[d.category]}</td>
                    <td className="px-4 py-3 text-xs">{d.legalEntity?.proposedName ?? d.brand?.name ?? "Unassigned"}</td>
                    <td className="px-4 py-3 text-xs">{d.taxYear ?? "—"}</td>
                    <td className="px-4 py-3 text-xs">{labelize(d.reviewStatus)}</td>
                    <td className="px-4 py-3 text-right">
                      <a className="text-amber-200/90 hover:text-amber-100" href={`/api/accountant/business-documents/${d.id}/download`}>Download</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <h2 className="font-display text-xl text-white">Generated reports</h2>
      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-white/45">
            <tr>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Kind</th>
              <th className="px-4 py-3">Range</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="text-white/80">
            {docs.map((d) => (
              <tr key={d.id} className="border-b border-white/5">
                <td className="px-4 py-3 text-white/60">{d.createdAt.toLocaleString()}</td>
                <td className="px-4 py-3">{d.title}</td>
                <td className="px-4 py-3 text-xs">{d.kind}</td>
                <td className="px-4 py-3 text-xs text-white/50">
                  {d.dateRangeStart ? d.dateRangeStart.toLocaleDateString() : "—"}
                  {" → "}
                  {d.dateRangeEnd ? d.dateRangeEnd.toLocaleDateString() : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  {d.r2Key ? (
                    <a
                      className="text-amber-200/90 hover:text-amber-100"
                      href={`/api/accountant/download?key=${encodeURIComponent(d.r2Key)}`}
                    >
                      Download
                    </a>
                  ) : (
                    <span className="text-white/35">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
