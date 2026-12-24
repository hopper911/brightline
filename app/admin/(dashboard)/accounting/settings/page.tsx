import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { seedDemoAction } from "@/lib/business-accounting/actions";
import { buttonClass, Card, Flash, PageHeader, SummaryCard } from "@/components/business-accounting/ui";
import { usesLocalStorage } from "@/lib/business-accounting/storage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings · Accounting · Admin", robots: { index: false, follow: false } };

export default async function AccountingSettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [brands, categories, entities] = await Promise.all([
    prisma.businessBrand.count(),
    prisma.expenseCategory.count(),
    prisma.legalEntity.count(),
  ]);
  return (
    <>
      <PageHeader title="Accounting settings" description="Demonstration data, storage, and links to related areas." />
      <Flash searchParams={sp} />
      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Business entities" value={entities} />
        <SummaryCard label="Brands" value={brands} />
        <SummaryCard label="Expense categories" value={categories} />
      </div>
      <Card title="Demonstration profiles">
        <p className="mb-3 text-sm text-white/60">
          Adds MiroTech Solutions and Bright Line Photography as brand profiles with legal structure undecided, plus the initial expense categories. Existing records are not changed.
        </p>
        <form action={seedDemoAction}>
          <input type="hidden" name="returnTo" value="/admin/accounting/settings" />
          <button className={buttonClass} type="submit">
            Add demonstration brands and categories
          </button>
        </form>
      </Card>
      <Card title="Document storage">
        <p className="text-sm text-white/70">
          {usesLocalStorage()
            ? "Development storage: private local directory .business-accounting-storage, outside the public folder."
            : "Private accounting bucket objects under accounting/business-documents/, accounting/receipts/, accounting/documents/, and accounting/exports/. The public photography bucket is not used."}
        </p>
        <p className="mt-2 text-xs text-white/45">Uploads stay quarantined until ClamAV clears them. A failed or unavailable scan leaves the file inaccessible. Manual release is not a malware scan.</p>
      </Card>
      <Card title="Related areas">
        <ul className="space-y-1 text-sm">
          <li>
            <Link href="/studio/finance" className="underline">
              Studio finance
            </Link>
          </li>
          <li>
            <Link href="/studio/invoices" className="underline">
              Studio invoices
            </Link>
          </li>
          <li>
            <Link href="/accountant" className="underline">
              Accountant portal
            </Link>
          </li>
          <li>
            <Link href="/admin/business" className="underline">
              Business metrics
            </Link>
          </li>
        </ul>
      </Card>
    </>
  );
}
