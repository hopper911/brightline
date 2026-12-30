import { redirect } from "next/navigation";
import { getAccountantPortalContext } from "@/lib/accountant/auth";
import { loadAccountantScope } from "@/lib/business-accounting/access";
import { RequestCenter } from "@/components/business-accounting/RequestCenter";
import { Flash, PageHeader } from "@/components/business-accounting/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests · Accountant", robots: { index: false, follow: false } };

export default async function AccountantRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await getAccountantPortalContext();
  if (!ctx) redirect("/accountant/login");
  const sp = await searchParams;
  const scope = await loadAccountantScope(ctx);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Review requests"
        description="Ask the owner for missing receipts, statements, registration documents, and classification answers. The owner marks requests resolved."
      />
      <Flash searchParams={sp} />
      <RequestCenter scope={scope} returnTo="/accountant/requests" viewer={ctx.kind === "owner" ? "owner" : "accountant"} />
    </div>
  );
}
