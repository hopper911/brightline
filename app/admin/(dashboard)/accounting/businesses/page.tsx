import Link from "next/link";
import { prisma } from "@/lib/prisma";
import {
  addAddressAction,
  addAgentAction,
  addOwnerAction,
  assignBrandAction,
  createBrandAction,
  createEntityAction,
  endAssignmentAction,
  seedDemoAction,
  updateEntityAction,
  updateTaxProfileAction,
} from "@/lib/business-accounting/actions";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import { isoDate } from "@/lib/business-accounting/money";
import { labelize } from "@/lib/business-accounting/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Businesses · Accounting · Admin", robots: { index: false, follow: false } };

type SP = Record<string, string | string[] | undefined>;
const RETURN = "/admin/accounting/businesses";

const structures = [
  { value: "UNDECIDED", label: "Undecided" },
  { value: "PRE_FORMATION", label: "Pre-formation" },
  { value: "SOLE_PROPRIETORSHIP", label: "Sole proprietorship" },
  { value: "SINGLE_MEMBER_LLC", label: "Single-member LLC" },
  { value: "MULTI_MEMBER_LLC", label: "Multi-member LLC" },
  { value: "CORPORATION", label: "Corporation" },
  { value: "PARTNERSHIP", label: "Partnership" },
];
const statuses = ["PROPOSED", "PREPARING", "SUBMITTED", "REGISTERED", "ACTIVE", "SUSPENDED", "DISSOLVED"].map((v) => ({ value: v, label: labelize(v) }));

export default async function BusinessesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const selectedId = typeof sp.entity === "string" ? sp.entity : undefined;
  const [entities, brands, selected] = await Promise.all([
    prisma.legalEntity.findMany({ orderBy: { createdAt: "asc" }, include: { brandAssignments: { where: { effectiveTo: null }, include: { brand: true } } } }),
    prisma.businessBrand.findMany({ orderBy: { name: "asc" }, include: { assignments: { include: { legalEntity: true }, orderBy: { effectiveFrom: "desc" } } } }),
    selectedId
      ? prisma.legalEntity.findUnique({
          where: { id: selectedId },
          include: {
            owners: true,
            registeredAgents: { orderBy: { createdAt: "desc" } },
            addresses: { orderBy: { createdAt: "desc" } },
            taxProfile: true,
            changes: { orderBy: { createdAt: "desc" }, take: 40 },
            documents: { select: { id: true, title: true, category: true, storageStatus: true } },
            brandAssignments: { include: { brand: true }, orderBy: { effectiveFrom: "desc" } },
          },
        })
      : null,
  ]);
  const detailReturn = selected ? `${RETURN}?entity=${selected.id}` : RETURN;

  return (
    <>
      <PageHeader
        title="Businesses and brands"
        description="Brands are public-facing names. A brand is not treated as a legal entity until it is assigned to one. Registration details stay unverified until supporting evidence is attached and you confirm them."
      />
      <Flash searchParams={sp} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Brands">
          {brands.length === 0 ? (
            <EmptyState title="No brands yet">
              <form action={seedDemoAction}>
                <input type="hidden" name="returnTo" value={RETURN} />
                <button className={buttonClass} type="submit">
                  Add MiroTech Solutions and Bright Line Photography demonstration profiles
                </button>
              </form>
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {brands.map((b) => {
                const active = b.assignments.filter((a) => !a.effectiveTo);
                return (
                  <li key={b.id} className="rounded-xl border border-white/10 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-white">{b.name}</p>
                        <p className="text-xs text-white/50">
                          {b.industry ?? "Industry not set"}
                          {b.website ? (
                            <>
                              {" · "}
                              <a href={b.website} className="underline" target="_blank" rel="noreferrer">
                                {b.website.replace(/^https?:\/\//, "")}
                              </a>
                            </>
                          ) : null}
                        </p>
                      </div>
                      {b.isDemonstration ? <StatusBadge value="DEMONSTRATION" /> : null}
                    </div>
                    {b.services ? <p className="mt-2 text-xs text-white/55">{b.services}</p> : null}
                    <p className="mt-2 text-xs text-white/60">
                      {active.length
                        ? `Assigned to: ${active.map((a) => a.legalEntity.verifiedLegalName ?? a.legalEntity.proposedName).join(", ")}`
                        : "Not assigned to a legal entity. Legal structure undecided."}
                    </p>
                    {entities.length ? (
                      <form action={assignBrandAction} className="mt-3 flex flex-wrap items-end gap-2">
                        <input type="hidden" name="returnTo" value={RETURN} />
                        <input type="hidden" name="brandId" value={b.id} />
                        <select name="legalEntityId" className={`${inputClass} mt-0 w-auto`} required>
                          <option value="">Assign to entity…</option>
                          {entities.map((e) => (
                            <option key={e.id} value={e.id} className="bg-neutral-900">
                              {e.verifiedLegalName ?? e.proposedName}
                            </option>
                          ))}
                        </select>
                        <button className={secondaryButtonClass} type="submit">
                          Assign
                        </button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <form action={createBrandAction} className="mt-5 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
            <input type="hidden" name="returnTo" value={RETURN} />
            <Field label="New brand name">
              <input name="name" required className={inputClass} />
            </Field>
            <Field label="Website">
              <input name="website" className={inputClass} />
            </Field>
            <Field label="Industry">
              <input name="industry" className={inputClass} />
            </Field>
            <Field label="Description">
              <input name="description" className={inputClass} />
            </Field>
            <div className="sm:col-span-2">
              <button className={buttonClass} type="submit">
                Add brand
              </button>
            </div>
          </form>
        </Card>

        <Card title="Legal entities">
          {entities.length === 0 ? (
            <EmptyState title="No legal entities recorded">Create a proposed business profile when you are ready to plan formation.</EmptyState>
          ) : (
            <Table headers={["Name", "Structure", "Status", "Brands", ""]}>
              {entities.map((e) => (
                <tr key={e.id}>
                  <Td>
                    <span className="text-white">{e.verifiedLegalName ?? e.proposedName}</span>
                    {e.verifiedLegalName ? <span className="block text-xs text-white/40">Proposed: {e.proposedName}</span> : null}
                  </Td>
                  <Td>{labelize(e.legalStructure)}</Td>
                  <Td>
                    <StatusBadge value={e.formationStatus} />
                  </Td>
                  <Td>{e.brandAssignments.map((a) => a.brand.name).join(", ") || "—"}</Td>
                  <Td>
                    <Link href={`${RETURN}?entity=${e.id}`} className="text-xs underline">
                      Open
                    </Link>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
          <form action={createEntityAction} className="mt-5 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
            <input type="hidden" name="returnTo" value={RETURN} />
            <Field label="Proposed business name">
              <input name="proposedName" required className={inputClass} />
            </Field>
            <Field label="Formation jurisdiction">
              <input name="formationJurisdiction" defaultValue="New Jersey" className={inputClass} />
            </Field>
            <Field label="Legal structure">
              <Select name="legalStructure" options={structures} defaultValue="UNDECIDED" />
            </Field>
            <Field label="Industry">
              <input name="industry" className={inputClass} />
            </Field>
            <Field label="Website">
              <input name="website" className={inputClass} />
            </Field>
            <Field label="Description">
              <input name="description" className={inputClass} />
            </Field>
            <div className="sm:col-span-2">
              <button className={buttonClass} type="submit">
                Create proposed business
              </button>
            </div>
          </form>
        </Card>
      </div>

      {selected ? (
        <div className="space-y-6">
          <Card title={`Profile: ${selected.verifiedLegalName ?? selected.proposedName}`}>
            <form action={updateEntityAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input type="hidden" name="returnTo" value={detailReturn} />
              <input type="hidden" name="id" value={selected.id} />
              <Field label="Proposed business name">
                <input name="proposedName" defaultValue={selected.proposedName} required className={inputClass} />
              </Field>
              <Field label="Verified legal business name">
                <input name="verifiedLegalName" defaultValue={selected.verifiedLegalName ?? ""} className={inputClass} />
              </Field>
              <Field label="Industry">
                <input name="industry" defaultValue={selected.industry ?? ""} className={inputClass} />
              </Field>
              <Field label="Website">
                <input name="website" defaultValue={selected.website ?? ""} className={inputClass} />
              </Field>
              <Field label="Formation jurisdiction">
                <input name="formationJurisdiction" defaultValue={selected.formationJurisdiction ?? ""} className={inputClass} />
              </Field>
              <Field label="Formation date" hint="Leave blank until known.">
                <input type="date" name="formationDate" defaultValue={isoDate(selected.formationDate)} className={inputClass} />
              </Field>
              <Field label="Legal structure">
                <Select name="legalStructure" options={structures} defaultValue={selected.legalStructure} />
              </Field>
              <Field label="Formation status">
                <Select name="formationStatus" options={statuses} defaultValue={selected.formationStatus} />
              </Field>
              <Field label="Registration identifier" hint="Leave blank until issued.">
                <input name="registrationIdentifier" defaultValue={selected.registrationIdentifier ?? ""} className={inputClass} />
              </Field>
              <Field label="EIN" hint={selected.maskedEin ? `Stored as ${selected.maskedEin}. Enter a new value to replace it.` : "Only the last four digits are stored."}>
                <input name="ein" autoComplete="off" className={inputClass} />
              </Field>
              <Field label="Contact email">
                <input name="contactEmail" type="email" defaultValue={selected.contactEmail ?? ""} className={inputClass} />
              </Field>
              <Field label="Contact phone">
                <input name="contactPhone" defaultValue={selected.contactPhone ?? ""} className={inputClass} />
              </Field>
              <Field label="Fiscal year starts in month">
                <input name="fiscalYearStartMonth" type="number" min={1} max={12} defaultValue={selected.fiscalYearStartMonth} className={inputClass} />
              </Field>
              <Field label="Description">
                <textarea name="description" defaultValue={selected.description ?? ""} className={inputClass} rows={2} />
              </Field>
              <label className="flex items-center gap-2 self-end text-sm text-white/70">
                <input type="checkbox" name="ownerConfirmed" />I confirm the registration status using the attached evidence
              </label>
              <div className="flex items-end">
                <button className={buttonClass} type="submit">
                  Save profile
                </button>
              </div>
            </form>
            <p className="mt-3 text-xs text-white/45">
              Registered and Active require an available corporate or government registration document for this entity, a verified legal name, and your confirmation.
              {selected.registrationVerifiedAt ? ` Verified ${isoDate(selected.registrationVerifiedAt)}.` : ""}
            </p>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Brand assignments">
              {selected.brandAssignments.length === 0 ? (
                <EmptyState title="No brands assigned" />
              ) : (
                <ul className="space-y-2 text-sm">
                  {selected.brandAssignments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 border-b border-white/5 pb-2">
                      <span>
                        {a.brand.name}{" "}
                        <span className="text-xs text-white/40">
                          from {isoDate(a.effectiveFrom)}
                          {a.effectiveTo ? ` to ${isoDate(a.effectiveTo)}` : ""}
                        </span>
                      </span>
                      {!a.effectiveTo ? (
                        <form action={endAssignmentAction}>
                          <input type="hidden" name="returnTo" value={detailReturn} />
                          <input type="hidden" name="assignmentId" value={a.id} />
                          <button className={secondaryButtonClass} type="submit">
                            End assignment
                          </button>
                        </form>
                      ) : (
                        <StatusBadge value="ENDED" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Ownership structure">
              {selected.owners.length === 0 ? <EmptyState title="No owners recorded" /> : (
                <ul className="space-y-1 text-sm">
                  {selected.owners.map((o) => (
                    <li key={o.id}>
                      {o.name} {o.role ? `· ${o.role}` : ""} {o.ownershipPercent ? `· ${o.ownershipPercent.toString()}%` : ""}
                    </li>
                  ))}
                </ul>
              )}
              <form action={addOwnerAction} className="mt-4 grid gap-3 sm:grid-cols-3">
                <input type="hidden" name="returnTo" value={detailReturn} />
                <input type="hidden" name="legalEntityId" value={selected.id} />
                <Field label="Name">
                  <input name="name" required className={inputClass} />
                </Field>
                <Field label="Role">
                  <input name="role" className={inputClass} />
                </Field>
                <Field label="Ownership %">
                  <input name="ownershipPercent" inputMode="decimal" className={inputClass} />
                </Field>
                <button className={buttonClass} type="submit">
                  Add owner
                </button>
              </form>
            </Card>

            <Card title="Registered agent">
              {selected.registeredAgents.filter((a) => a.isCurrent).length === 0 ? <EmptyState title="No registered agent recorded" /> : (
                <ul className="text-sm">
                  {selected.registeredAgents
                    .filter((a) => a.isCurrent)
                    .map((a) => (
                      <li key={a.id}>
                        {a.name} {a.organization ? `· ${a.organization}` : ""}
                        <span className="block text-xs text-white/45">{[a.addressLine1, a.city, a.region, a.postalCode].filter(Boolean).join(", ")}</span>
                      </li>
                    ))}
                </ul>
              )}
              <form action={addAgentAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="returnTo" value={detailReturn} />
                <input type="hidden" name="legalEntityId" value={selected.id} />
                <Field label="Agent name">
                  <input name="name" required className={inputClass} />
                </Field>
                <Field label="Organization">
                  <input name="organization" className={inputClass} />
                </Field>
                <Field label="Address">
                  <input name="addressLine1" className={inputClass} />
                </Field>
                <Field label="City">
                  <input name="city" className={inputClass} />
                </Field>
                <Field label="State">
                  <input name="region" className={inputClass} />
                </Field>
                <Field label="Postal code">
                  <input name="postalCode" className={inputClass} />
                </Field>
                <button className={buttonClass} type="submit">
                  Save registered agent
                </button>
              </form>
            </Card>

            <Card title="Business addresses">
              {selected.addresses.filter((a) => a.isCurrent).length === 0 ? <EmptyState title="No addresses recorded" /> : (
                <ul className="text-sm">
                  {selected.addresses
                    .filter((a) => a.isCurrent)
                    .map((a) => (
                      <li key={a.id}>
                        <span className="text-xs uppercase text-white/40">{a.kind}</span> {[a.addressLine1, a.addressLine2, a.city, a.region, a.postalCode].filter(Boolean).join(", ")}
                      </li>
                    ))}
                </ul>
              )}
              <form action={addAddressAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="returnTo" value={detailReturn} />
                <input type="hidden" name="legalEntityId" value={selected.id} />
                <Field label="Type">
                  <Select name="kind" options={[{ value: "MAILING", label: "Mailing" }, { value: "PRINCIPAL", label: "Principal office" }]} />
                </Field>
                <Field label="Address line 1">
                  <input name="addressLine1" required className={inputClass} />
                </Field>
                <Field label="Address line 2">
                  <input name="addressLine2" className={inputClass} />
                </Field>
                <Field label="City">
                  <input name="city" className={inputClass} />
                </Field>
                <Field label="State">
                  <input name="region" className={inputClass} />
                </Field>
                <Field label="Postal code">
                  <input name="postalCode" className={inputClass} />
                </Field>
                <button className={buttonClass} type="submit">
                  Save address
                </button>
              </form>
            </Card>

            <Card title="Tax profile">
              <form action={updateTaxProfileAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="returnTo" value={detailReturn} />
                <input type="hidden" name="legalEntityId" value={selected.id} />
                <Field label="Tax classification">
                  <input name="taxClassification" defaultValue={selected.taxProfile?.taxClassification ?? ""} placeholder="Undetermined" className={inputClass} />
                </Field>
                <Field label="Accounting method status">
                  <input name="accountingMethodStatus" defaultValue={selected.taxProfile?.accountingMethodStatus ?? "UNDETERMINED"} className={inputClass} />
                </Field>
                <Field label="Verification">
                  <Select
                    name="verificationStatus"
                    defaultValue={selected.taxProfile?.verificationStatus ?? "UNVERIFIED"}
                    options={[{ value: "UNVERIFIED", label: "Unverified" }, { value: "VERIFIED", label: "Verified" }]}
                  />
                </Field>
                <Field label="Notes">
                  <input name="notes" defaultValue={selected.taxProfile?.notes ?? ""} className={inputClass} />
                </Field>
                <label className="flex items-center gap-2 text-sm text-white/70">
                  <input type="checkbox" name="ownerConfirmed" />I confirm the verified classification
                </label>
                <button className={buttonClass} type="submit">
                  Save tax profile
                </button>
              </form>
            </Card>

            <Card title="Associated documents">
              {selected.documents.length === 0 ? (
                <EmptyState title="No documents attached">
                  <Link href={`/admin/accounting/documents?entity=${selected.id}`} className="underline">
                    Upload formation documents
                  </Link>
                </EmptyState>
              ) : (
                <ul className="space-y-1 text-sm">
                  {selected.documents.map((d) => (
                    <li key={d.id} className="flex justify-between gap-2">
                      <a href={`/api/admin/accounting/documents/${d.id}/download`} className="underline">
                        {d.title}
                      </a>
                      <StatusBadge value={d.storageStatus} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title="Historical modifications">
            {selected.changes.length === 0 ? (
              <EmptyState title="No changes recorded" />
            ) : (
              <Table headers={["When", "Field", "Previous", "New"]}>
                {selected.changes.map((c) => (
                  <tr key={c.id}>
                    <Td>{c.createdAt.toLocaleString()}</Td>
                    <Td>{c.field}</Td>
                    <Td>{c.previousValue ?? "—"}</Td>
                    <Td>{c.newValue ?? "—"}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>
      ) : null}
    </>
  );
}
