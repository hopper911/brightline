import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  addChecklistForBrandAction,
  createRegistrationAction,
  updateChecklistItemAction,
  updateRegistrationAction,
} from "@/lib/business-accounting/actions";
import { EntityBrandFields, loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import { OFFICIAL_REFERENCES, labelize } from "@/lib/business-accounting/constants";
import { formatMoney, isoDate } from "@/lib/business-accounting/money";
import { isRegistrationOverdue } from "@/lib/business-accounting/registrations";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registrations · Accounting · Admin", robots: { index: false, follow: false } };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const RETURN = "/admin/accounting/registrations";
const applicability = [
  { value: "REQUIRED", label: "Required" },
  { value: "NOT_APPLICABLE", label: "Not applicable" },
  { value: "AWAITING_PROFESSIONAL_REVIEW", label: "Awaiting professional review" },
];
const regStatuses = ["PLANNED", "PREPARING", "SUBMITTED", "PENDING", "ACTIVE", "EXPIRED", "REJECTED", "WITHDRAWN"].map((v) => ({ value: v, label: labelize(v) }));
const itemStatuses = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "BLOCKED"].map((v) => ({ value: v, label: labelize(v) }));

export default async function RegistrationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = one(sp.q);
  const status = one(sp.status);
  const jurisdiction = one(sp.jurisdiction);
  const entity = one(sp.entity);
  const verified = one(sp.verified);
  const sort = one(sp.sort) ?? "renewal";
  const editId = one(sp.edit);

  const where: Prisma.BusinessRegistrationWhereInput = {
    AND: [
      q
        ? {
            OR: [
              { registrationType: { contains: q, mode: "insensitive" } },
              { governmentAgency: { contains: q, mode: "insensitive" } },
              { referenceNumber: { contains: q, mode: "insensitive" } },
              { internalNotes: { contains: q, mode: "insensitive" } },
            ],
          }
        : {},
      status ? { status: status as Prisma.BusinessRegistrationWhereInput["status"] } : {},
      jurisdiction ? { jurisdiction: { contains: jurisdiction, mode: "insensitive" } } : {},
      entity ? { legalEntityId: entity } : {},
      verified === "yes" ? { verified: true } : verified === "no" ? { verified: false } : {},
    ],
  };
  const orderBy: Prisma.BusinessRegistrationOrderByWithRelationInput =
    sort === "type" ? { registrationType: "asc" } : sort === "status" ? { status: "asc" } : sort === "created" ? { createdAt: "desc" } : { renewalDeadline: { sort: "asc", nulls: "last" } };

  const [options, registrations, checklist, editing, entities, brands] = await Promise.all([
    loadScopeOptions(),
    prisma.businessRegistration.findMany({
      where,
      orderBy,
      include: { legalEntity: true, brand: true, documents: { select: { id: true, title: true, storageStatus: true } }, history: { orderBy: { createdAt: "desc" }, take: 5 } },
    }),
    prisma.formationChecklistItem.findMany({ orderBy: [{ legalEntityId: "asc" }, { sortOrder: "asc" }], include: { legalEntity: true, brand: true } }),
    editId ? prisma.businessRegistration.findUnique({ where: { id: editId }, include: { history: { orderBy: { createdAt: "desc" } }, documents: true } }) : null,
    prisma.legalEntity.findMany({ select: { id: true, proposedName: true } }),
    prisma.businessBrand.findMany({ select: { id: true, name: true } }),
  ]);
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Business formation and registrations"
        description="Track formation steps and registration records. Nothing here files with a government agency. Requirements, fees, and deadlines are entered by you or confirmed with a professional."
      />
      <Flash searchParams={sp} />

      <Card title="Official references">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {OFFICIAL_REFERENCES.map((r) => (
            <li key={r.url}>
              <a href={r.url} target="_blank" rel="noreferrer" className="text-white/80 underline decoration-white/20 underline-offset-4 hover:text-white">
                {r.label}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-white/45">Check each agency&apos;s site for current requirements. Local business and licensing requirements depend on the municipality.</p>
      </Card>

      <Card title="Formation checklist">
        {checklist.length === 0 ? (
          <EmptyState title="No checklist items yet">Create a business profile, or start a checklist for a brand below.</EmptyState>
        ) : (
          <div className="space-y-3">
            {checklist.map((item) => (
              <form key={item.id} action={updateChecklistItemAction} className="grid items-end gap-2 rounded-xl border border-white/10 p-3 md:grid-cols-[1.4fr_1fr_1fr_0.8fr_1.4fr_auto]">
                <input type="hidden" name="returnTo" value={RETURN} />
                <input type="hidden" name="id" value={item.id} />
                <div>
                  <p className="text-sm text-white">{item.label}</p>
                  <p className="text-xs text-white/40">{item.legalEntity?.proposedName ?? item.brand?.name ?? "Unassigned"}</p>
                </div>
                <Select name="applicability" options={applicability} defaultValue={item.applicability} />
                <Select name="status" options={itemStatuses} defaultValue={item.status} />
                <input name="jurisdiction" defaultValue={item.jurisdiction ?? ""} placeholder="Jurisdiction" className={`${inputClass} mt-0`} />
                <input name="notes" defaultValue={item.notes ?? ""} placeholder="Notes" className={`${inputClass} mt-0`} />
                <input type="hidden" name="officialUrl" value={item.officialUrl ?? ""} />
                <button className={secondaryButtonClass} type="submit">
                  Save
                </button>
              </form>
            ))}
          </div>
        )}
        <form action={addChecklistForBrandAction} className="mt-4 flex flex-wrap items-end gap-2 border-t border-white/10 pt-4">
          <input type="hidden" name="returnTo" value={RETURN} />
          <label className="text-xs text-white/60">
            Brand
            <select name="brandId" className={inputClass}>
              <option value="">None</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id} className="bg-neutral-900">
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-white/60">
            Entity
            <select name="legalEntityId" className={inputClass}>
              <option value="">None</option>
              {entities.map((e) => (
                <option key={e.id} value={e.id} className="bg-neutral-900">
                  {e.proposedName}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-white/60">
            Jurisdiction
            <input name="jurisdiction" defaultValue="New Jersey" className={inputClass} />
          </label>
          <button className={buttonClass} type="submit">
            Create checklist
          </button>
        </form>
      </Card>

      <Card title="Registration records">
        <form method="get" className="mb-4 grid gap-2 md:grid-cols-6">
          <input name="q" defaultValue={q ?? ""} placeholder="Search" className={`${inputClass} mt-0`} />
          <Select name="status" options={regStatuses} defaultValue={status} placeholder="Any status" />
          <input name="jurisdiction" defaultValue={jurisdiction ?? ""} placeholder="Jurisdiction" className={`${inputClass} mt-0`} />
          <select name="entity" defaultValue={entity ?? ""} className={`${inputClass} mt-0`}>
            <option value="">Any entity</option>
            {options.entities.map((e) => (
              <option key={e.value} value={e.value} className="bg-neutral-900">
                {e.label}
              </option>
            ))}
          </select>
          <Select name="verified" defaultValue={verified} placeholder="Verified or not" options={[{ value: "yes", label: "Verified" }, { value: "no", label: "Unverified" }]} />
          <div className="flex gap-2">
            <Select name="sort" defaultValue={sort} options={[{ value: "renewal", label: "Sort: renewal" }, { value: "type", label: "Sort: type" }, { value: "status", label: "Sort: status" }, { value: "created", label: "Sort: newest" }]} />
            <button className={buttonClass} type="submit">
              Filter
            </button>
          </div>
        </form>
        {registrations.length === 0 ? (
          <EmptyState title="No registration records match" />
        ) : (
          <Table headers={["Type", "Entity", "Jurisdiction", "Applicability", "Status", "Verification", "Renewal", "Documents", ""]}>
            {registrations.map((r) => {
              const overdue = isRegistrationOverdue(r, now);
              return (
                <tr key={r.id}>
                  <Td>
                    {r.registrationType}
                    <span className="block text-xs text-white/40">{r.governmentAgency ?? ""}</span>
                  </Td>
                  <Td>{r.legalEntity.verifiedLegalName ?? r.legalEntity.proposedName}</Td>
                  <Td>{r.jurisdiction}</Td>
                  <Td>
                    <StatusBadge value={r.applicability} />
                  </Td>
                  <Td>
                    <StatusBadge value={r.status} />
                  </Td>
                  <Td>{r.verified ? <StatusBadge value="VERIFIED" /> : <StatusBadge value="UNVERIFIED" />}</Td>
                  <Td>
                    {isoDate(r.renewalDeadline ?? r.expirationDate) || "—"} {overdue ? <StatusBadge value="OVERDUE" /> : null}
                  </Td>
                  <Td>
                    {r.documents.length
                      ? r.documents.map((d) => (
                          <a key={d.id} href={`/api/admin/accounting/documents/${d.id}/download`} className="block text-xs underline">
                            {d.title}
                          </a>
                        ))
                      : "—"}
                  </Td>
                  <Td>
                    <Link href={`${RETURN}?edit=${r.id}`} className="text-xs underline">
                      Edit
                    </Link>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      {editing ? (
        <Card title={`Edit registration: ${editing.registrationType}`}>
          <form action={updateRegistrationAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="returnTo" value={`${RETURN}?edit=${editing.id}`} />
            <input type="hidden" name="id" value={editing.id} />
            <Field label="Registration type">
              <input name="registrationType" defaultValue={editing.registrationType} required className={inputClass} />
            </Field>
            <Field label="Government agency">
              <input name="governmentAgency" defaultValue={editing.governmentAgency ?? ""} className={inputClass} />
            </Field>
            <Field label="Jurisdiction">
              <input name="jurisdiction" defaultValue={editing.jurisdiction} required className={inputClass} />
            </Field>
            <Field label="Applicability">
              <Select name="applicability" options={applicability} defaultValue={editing.applicability} />
            </Field>
            <Field label="Status">
              <Select name="status" options={regStatuses} defaultValue={editing.status} />
            </Field>
            <Field label="Reference number">
              <input name="referenceNumber" defaultValue={editing.referenceNumber ?? ""} className={inputClass} />
            </Field>
            <Field label="Filing date">
              <input type="date" name="filingDate" defaultValue={isoDate(editing.filingDate)} className={inputClass} />
            </Field>
            <Field label="Effective date">
              <input type="date" name="effectiveDate" defaultValue={isoDate(editing.effectiveDate)} className={inputClass} />
            </Field>
            <Field label="Expiration date">
              <input type="date" name="expirationDate" defaultValue={isoDate(editing.expirationDate)} className={inputClass} />
            </Field>
            <Field label="Renewal deadline">
              <input type="date" name="renewalDeadline" defaultValue={isoDate(editing.renewalDeadline)} className={inputClass} />
            </Field>
            <Field label="Filing cost">
              <input name="filingCost" defaultValue={editing.filingCost?.toFixed(2) ?? ""} inputMode="decimal" className={inputClass} />
            </Field>
            <Field label="Official website">
              <input name="officialWebsite" defaultValue={editing.officialWebsite ?? ""} className={inputClass} />
            </Field>
            <Field label="Assigned owner">
              <input name="assignedOwner" defaultValue={editing.assignedOwner ?? ""} className={inputClass} />
            </Field>
            <Field label="Accountant review">
              <input name="accountantReview" defaultValue={editing.accountantReview ?? ""} className={inputClass} />
            </Field>
            <Field label="Attorney review">
              <input name="attorneyReview" defaultValue={editing.attorneyReview ?? ""} className={inputClass} />
            </Field>
            <Field label="Internal notes">
              <textarea name="internalNotes" defaultValue={editing.internalNotes ?? ""} className={inputClass} rows={2} />
            </Field>
            <Field label="History note">
              <input name="historyNote" className={inputClass} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-white/70">
              <input type="checkbox" name="verified" defaultChecked={editing.verified} /> Mark verified
            </label>
            <label className="flex items-center gap-2 text-sm text-white/70">
              <input type="checkbox" name="ownerConfirmed" /> Owner confirmation
            </label>
            <div className="flex items-end gap-2">
              <button className={buttonClass} type="submit">
                Save registration
              </button>
              <Link href={`/admin/accounting/documents?registration=${editing.id}`} className={secondaryButtonClass}>
                Attach document
              </Link>
            </div>
          </form>
          <div className="mt-5">
            <h3 className="mb-2 text-xs uppercase tracking-wider text-white/50">Status history</h3>
            <ul className="space-y-1 text-sm text-white/70">
              {editing.history.map((h) => (
                <li key={h.id}>
                  {h.createdAt.toLocaleString()} · {h.fromStatus ? `${labelize(h.fromStatus)} → ` : ""}
                  {labelize(h.toStatus)} {h.note ? `· ${h.note}` : ""}
                </li>
              ))}
            </ul>
          </div>
          {editing.filingCost ? <p className="mt-2 text-xs text-white/40">Recorded filing cost: {formatMoney(editing.filingCost)}</p> : null}
        </Card>
      ) : null}

      <Card title="Add registration record">
        {entities.length === 0 ? (
          <EmptyState title="Create a business profile first">
            <Link href="/admin/accounting/businesses" className="underline">
              Go to businesses
            </Link>
          </EmptyState>
        ) : (
          <form action={createRegistrationAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="returnTo" value={RETURN} />
            <EntityBrandFields options={options} allowBlank />
            <Field label="Registration type">
              <input name="registrationType" required placeholder="e.g. Certificate of formation" className={inputClass} />
            </Field>
            <Field label="Government agency">
              <input name="governmentAgency" className={inputClass} />
            </Field>
            <Field label="Jurisdiction">
              <input name="jurisdiction" defaultValue="New Jersey" required className={inputClass} />
            </Field>
            <Field label="Applicability">
              <Select name="applicability" options={applicability} defaultValue="AWAITING_PROFESSIONAL_REVIEW" />
            </Field>
            <Field label="Status">
              <Select name="status" options={regStatuses.filter((s) => s.value !== "ACTIVE")} defaultValue="PLANNED" />
            </Field>
            <Field label="Renewal deadline">
              <input type="date" name="renewalDeadline" className={inputClass} />
            </Field>
            <Field label="Official website">
              <input name="officialWebsite" className={inputClass} />
            </Field>
            <Field label="Internal notes">
              <input name="internalNotes" className={inputClass} />
            </Field>
            <div className="flex items-end">
              <button className={buttonClass} type="submit">
                Add registration
              </button>
            </div>
          </form>
        )}
      </Card>
    </>
  );
}
