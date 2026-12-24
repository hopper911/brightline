import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { createAssetAction, updateAssetReviewAction } from "@/lib/business-accounting/actions";
import { EntityBrandFields, loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import { labelize } from "@/lib/business-accounting/constants";
import { formatMoney, isoDate, sumMoney } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assets · Accounting · Admin", robots: { index: false, follow: false } };
const RETURN = "/admin/accounting/assets";
const assetTypes = ["Camera", "Lens", "Computer", "Monitor", "Storage device", "Photography equipment", "Networking equipment", "Furniture", "Software", "Other"].map((v) => ({ value: v, label: v }));
const reviewStatuses = ["NOT_REVIEWED", "AWAITING_ACCOUNTANT", "REVIEWED"].map((v) => ({ value: v, label: labelize(v) }));

export default async function AssetsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [options, assets, categories] = await Promise.all([
    loadScopeOptions(),
    prisma.businessAsset.findMany({
      orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
      include: { legalEntity: true, brand: true, documents: { select: { id: true, title: true } } },
    }),
    prisma.expenseCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  return (
    <>
      <PageHeader
        title="Equipment and asset register"
        description="Record equipment purchases and supporting documents. Depreciation is not calculated here; the accountant reviews depreciation separately."
      />
      <Flash searchParams={sp} />
      <Card title={`Assets (${assets.length}) · recorded purchase cost ${formatMoney(sumMoney(assets.map((a) => a.purchasePrice ?? 0)))}`}>
        {assets.length === 0 ? (
          <EmptyState title="No assets recorded" />
        ) : (
          <Table headers={["Asset", "Type", "Purchased", "Price", "Vendor", "Entity / brand", "Business use", "Documents", "Condition", "Depreciation review"]}>
            {assets.map((a) => (
              <tr key={a.id}>
                <Td>
                  {a.name}
                  <span className="block text-xs text-white/40">{[a.manufacturer, a.model, a.serialNumber].filter(Boolean).join(" · ")}</span>
                </Td>
                <Td>{a.assetType}</Td>
                <Td>{isoDate(a.purchaseDate) || "—"}</Td>
                <Td className="tabular-nums">{formatMoney(a.purchasePrice)}</Td>
                <Td>{a.vendor ?? "—"}</Td>
                <Td>{[a.legalEntity?.proposedName, a.brand?.name].filter(Boolean).join(" / ") || "Unassigned"}</Td>
                <Td>{a.businessUsePercent ? `${a.businessUsePercent.toString()}%` : "—"}</Td>
                <Td>
                  {a.documents.map((d) => (
                    <a key={d.id} href={`/api/admin/accounting/documents/${d.id}/download`} className="block text-xs underline">
                      {d.title}
                    </a>
                  ))}
                  <Link href={`/admin/accounting/documents?asset=${a.id}&category=ASSETS`} className="text-xs text-white/50 underline">
                    Attach
                  </Link>
                </Td>
                <Td>
                  {a.condition ?? "—"}
                  {a.disposalDate ? <span className="block text-xs text-white/40">Disposed {isoDate(a.disposalDate)} · {formatMoney(a.disposalProceeds)}</span> : null}
                </Td>
                <Td>
                  <form action={updateAssetReviewAction} className="flex flex-col gap-1">
                    <input type="hidden" name="returnTo" value={RETURN} />
                    <input type="hidden" name="id" value={a.id} />
                    <StatusBadge value={a.depreciationReviewStatus} />
                    <Select name="depreciationReviewStatus" options={reviewStatuses} defaultValue={a.depreciationReviewStatus} />
                    <button className={secondaryButtonClass} type="submit">
                      Update
                    </button>
                  </form>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Add asset">
        <form action={createAssetAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="returnTo" value={RETURN} />
          <Field label="Asset name">
            <input name="name" required className={inputClass} />
          </Field>
          <Field label="Asset type">
            <Select name="assetType" options={assetTypes} required placeholder="Choose type" />
          </Field>
          <Field label="Purchase date">
            <input type="date" name="purchaseDate" className={inputClass} />
          </Field>
          <Field label="Purchase price">
            <input name="purchasePrice" inputMode="decimal" className={inputClass} />
          </Field>
          <Field label="Vendor">
            <input name="vendor" className={inputClass} />
          </Field>
          <EntityBrandFields options={options} />
          <Field label="Manufacturer">
            <input name="manufacturer" className={inputClass} />
          </Field>
          <Field label="Model">
            <input name="model" className={inputClass} />
          </Field>
          <Field label="Serial number">
            <input name="serialNumber" className={inputClass} />
          </Field>
          <Field label="Business-use percentage">
            <input name="businessUsePercent" inputMode="decimal" className={inputClass} />
          </Field>
          <Field label="Condition">
            <input name="condition" className={inputClass} />
          </Field>
          <Field label="Category">
            <Select name="categoryId" options={categories.map((c) => ({ value: c.id, label: c.name }))} placeholder="None" />
          </Field>
          <Field label="Disposal date">
            <input type="date" name="disposalDate" className={inputClass} />
          </Field>
          <Field label="Disposal proceeds">
            <input name="disposalProceeds" inputMode="decimal" className={inputClass} />
          </Field>
          <Field label="Linked transaction ID">
            <input name="transactionId" className={inputClass} />
          </Field>
          <Field label="Notes">
            <input name="notes" className={inputClass} />
          </Field>
          <div className="flex items-end">
            <button className={buttonClass} type="submit">
              Save asset
            </button>
          </div>
        </form>
      </Card>
    </>
  );
}
