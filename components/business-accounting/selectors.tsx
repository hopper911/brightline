import { prisma } from "@/lib/prisma";
import { inputClass } from "./ui";

export async function loadScopeOptions() {
  const [entities, brands] = await Promise.all([
    prisma.legalEntity.findMany({ orderBy: { proposedName: "asc" }, select: { id: true, proposedName: true, verifiedLegalName: true } }),
    prisma.businessBrand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return {
    entities: entities.map((e) => ({ value: e.id, label: e.verifiedLegalName ?? `${e.proposedName} (proposed)` })),
    brands: brands.map((b) => ({ value: b.id, label: b.name })),
  };
}

export function EntityBrandFields({
  options,
  entityName = "legalEntityId",
  brandName = "brandId",
  entityDefault,
  brandDefault,
  allowBlank = true,
}: {
  options: Awaited<ReturnType<typeof loadScopeOptions>>;
  entityName?: string;
  brandName?: string;
  entityDefault?: string | null;
  brandDefault?: string | null;
  allowBlank?: boolean;
}) {
  return (
    <>
      <label className="block text-xs uppercase tracking-wider text-white/60">
        Legal entity
        <select name={entityName} defaultValue={entityDefault ?? ""} className={inputClass}>
          {allowBlank ? <option value="">Unassigned</option> : null}
          {options.entities.map((o) => (
            <option key={o.value} value={o.value} className="bg-neutral-900">
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs uppercase tracking-wider text-white/60">
        Brand
        <select name={brandName} defaultValue={brandDefault ?? ""} className={inputClass}>
          {allowBlank ? <option value="">Unassigned</option> : null}
          {options.brands.map((o) => (
            <option key={o.value} value={o.value} className="bg-neutral-900">
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function ScopeFilterForm({
  options,
  entity,
  brand,
  year,
  extra,
  showPeriod = true,
}: {
  options: Awaited<ReturnType<typeof loadScopeOptions>>;
  entity?: string;
  brand?: string;
  year?: string;
  extra?: Record<string, string | undefined>;
  showPeriod?: boolean;
}) {
  return (
    <form method="get" className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-xs uppercase tracking-wider text-white/60">
        Entity
        <select name="entity" defaultValue={entity ?? ""} className={inputClass}>
          <option value="">All entities</option>
          {options.entities.map((o) => (
            <option key={o.value} value={o.value} className="bg-neutral-900">
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs uppercase tracking-wider text-white/60">
        Brand
        <select name="brand" defaultValue={brand ?? ""} className={inputClass}>
          <option value="">All brands</option>
          {options.brands.map((o) => (
            <option key={o.value} value={o.value} className="bg-neutral-900">
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {showPeriod ? (
        <label className="text-xs uppercase tracking-wider text-white/60">
          Tax year
          <input name="year" inputMode="numeric" pattern="\d{4}" placeholder="All years" defaultValue={year ?? ""} className={inputClass} />
        </label>
      ) : null}
      {Object.entries(extra ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <div className="flex items-end">
        <button className="rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/15" type="submit">
          Apply
        </button>
      </div>
    </form>
  );
}

export function yearRange(year?: string): { from: Date | null; to: Date | null; year: number | null } {
  if (!year || !/^\d{4}$/.test(year)) return { from: null, to: null, year: null };
  const y = Number(year);
  return { from: new Date(Date.UTC(y, 0, 1)), to: new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)), year: y };
}
