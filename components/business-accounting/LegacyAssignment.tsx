import { assignLegacyRecordAction } from "@/lib/business-accounting/actions";
import { inputClass, secondaryButtonClass } from "./ui";

export function LegacyAssignment({
  kind,
  id,
  returnTo,
  legalEntityId,
  brandId,
  ownershipContext,
  entities,
  brands,
}: {
  kind: "invoice" | "payment" | "expense";
  id: string;
  returnTo: string;
  legalEntityId: string | null;
  brandId: string | null;
  ownershipContext: string | null;
  entities: Array<{ value: string; label: string }>;
  brands: Array<{ value: string; label: string }>;
}) {
  return (
    <form action={assignLegacyRecordAction} className="flex min-w-[190px] flex-col gap-1">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <select name="legalEntityId" defaultValue={legalEntityId ?? ""} className={`${inputClass} mt-0 text-xs`} aria-label="Legal entity">
        <option value="">Entity: unassigned</option>
        {entities.map((e) => (
          <option key={e.value} value={e.value} className="bg-neutral-900">
            {e.label}
          </option>
        ))}
      </select>
      <select name="brandId" defaultValue={brandId ?? ""} className={`${inputClass} mt-0 text-xs`} aria-label="Brand">
        <option value="">Brand: unassigned</option>
        {brands.map((b) => (
          <option key={b.value} value={b.value} className="bg-neutral-900">
            {b.label}
          </option>
        ))}
      </select>
      <select name="ownershipContext" defaultValue={ownershipContext ?? "UNASSIGNED"} className={`${inputClass} mt-0 text-xs`} aria-label="Ownership context">
        <option value="UNASSIGNED">Unassigned</option>
        <option value="PRE_FORMATION">Pre-formation</option>
        <option value="PERSONAL_HISTORICAL">Personal historical</option>
        <option value="ENTITY">Entity</option>
      </select>
      <button type="submit" className={secondaryButtonClass}>
        Save assignment
      </button>
    </form>
  );
}
