import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { updateDocumentAction, uploadDocumentAction } from "@/lib/business-accounting/actions";
import { EntityBrandFields, loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import { DOCUMENT_CATEGORY_LABELS, labelize } from "@/lib/business-accounting/constants";
import { DOCUMENT_CATEGORIES } from "@/lib/business-accounting/documents";
import { isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents · Accounting · Admin", robots: { index: false, follow: false } };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const RETURN = "/admin/accounting/documents";
const categoryOptions = DOCUMENT_CATEGORIES.map((c) => ({ value: c, label: DOCUMENT_CATEGORY_LABELS[c] }));

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = one(sp.q);
  const category = one(sp.category);
  const entity = one(sp.entity);
  const brand = one(sp.brand);
  const taxYear = one(sp.taxYear);
  const status = one(sp.status);
  const edit = one(sp.edit);

  const where: Prisma.BusinessDocumentWhereInput = {
    AND: [
      q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { fileName: { contains: q, mode: "insensitive" } }] } : {},
      category && (DOCUMENT_CATEGORIES as string[]).includes(category) ? { category: category as Prisma.BusinessDocumentWhereInput["category"] } : {},
      entity ? { legalEntityId: entity } : {},
      brand ? { brandId: brand } : {},
      taxYear && /^\d{4}$/.test(taxYear) ? { taxYear: Number(taxYear) } : {},
      status ? { storageStatus: status as Prisma.BusinessDocumentWhereInput["storageStatus"] } : { storageStatus: { not: "ARCHIVED" } },
    ],
  };
  const [options, documents, editing, registrations, transactions, assets] = await Promise.all([
    loadScopeOptions(),
    prisma.businessDocument.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 300,
      include: { legalEntity: true, brand: true, _count: { select: { versions: true, accessLogs: true } } },
    }),
    edit
      ? prisma.businessDocument.findUnique({
          where: { id: edit },
          include: { versions: { orderBy: { version: "desc" } }, accessLogs: { orderBy: { createdAt: "desc" }, take: 30 } },
        })
      : null,
    prisma.businessRegistration.findMany({ select: { id: true, registrationType: true, jurisdiction: true }, orderBy: { createdAt: "desc" } }),
    prisma.accountingTransaction.findMany({ select: { id: true, transactionDate: true, counterparty: true, amount: true }, orderBy: { transactionDate: "desc" }, take: 200 }),
    prisma.businessAsset.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader
        title="Business document vault"
        description="Documents are stored privately. Downloads require authorization and are recorded in the access history. Personal tax documents stay hidden from accountants until you share them."
      />
      <Flash searchParams={sp} />

      <Card title="Upload document">
        <form action={uploadDocumentAction} encType="multipart/form-data" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="returnTo" value={RETURN} />
          <Field label="File" hint="PDF, images, CSV, text, DOCX, or XLSX. Up to 15 MB.">
            <input type="file" name="file" required className={inputClass} />
          </Field>
          <Field label="Title">
            <input name="title" className={inputClass} />
          </Field>
          <Field label="Category">
            <Select name="category" options={categoryOptions} defaultValue={category} required placeholder="Choose category" />
          </Field>
          <EntityBrandFields options={options} entityDefault={entity} brandDefault={brand} />
          <Field label="Tax year">
            <input name="taxYear" inputMode="numeric" className={inputClass} />
          </Field>
          <Field label="Related transaction">
            <Select
              name="transactionId"
              defaultValue={one(sp.transaction)}
              placeholder="None"
              options={transactions.map((t) => ({ value: t.id, label: `${isoDate(t.transactionDate)} ${t.counterparty ?? ""} ${t.amount.toFixed(2)}` }))}
            />
          </Field>
          <Field label="Related registration">
            <Select
              name="registrationId"
              defaultValue={one(sp.registration)}
              placeholder="None"
              options={registrations.map((r) => ({ value: r.id, label: `${r.registrationType} (${r.jurisdiction})` }))}
            />
          </Field>
          <Field label="Related asset">
            <Select name="assetId" defaultValue={one(sp.asset)} placeholder="None" options={assets.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
          <Field label="Related financial account ID">
            <input name="financialAccountId" defaultValue={one(sp.account) ?? ""} className={inputClass} />
          </Field>
          <Field label="Expiration date">
            <input type="date" name="expiresAt" className={inputClass} />
          </Field>
          <Field label="Retention policy">
            <input name="retentionPolicy" placeholder="e.g. Keep 7 years" className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 self-end text-sm text-white/70">
            <input type="checkbox" name="restricted" /> Restrict from accountants
          </label>
          <div className="flex items-end">
            <button className={buttonClass} type="submit">
              Upload
            </button>
          </div>
        </form>
      </Card>

      <Card title="Documents">
        <form method="get" className="mb-4 grid gap-2 md:grid-cols-6">
          <input name="q" defaultValue={q ?? ""} placeholder="Search title or file name" className={`${inputClass} mt-0`} />
          <Select name="category" options={categoryOptions} defaultValue={category} placeholder="Any category" />
          <Select name="entity" options={options.entities} defaultValue={entity} placeholder="Any entity" />
          <Select name="brand" options={options.brands} defaultValue={brand} placeholder="Any brand" />
          <input name="taxYear" defaultValue={taxYear ?? ""} placeholder="Tax year" className={`${inputClass} mt-0`} />
          <div className="flex gap-2">
            <Select
              name="status"
              defaultValue={status}
              placeholder="Active documents"
              options={["AVAILABLE", "REJECTED", "QUARANTINED", "ARCHIVED"].map((v) => ({ value: v, label: labelize(v) }))}
            />
            <button className={buttonClass} type="submit">
              Filter
            </button>
          </div>
        </form>
        {documents.length === 0 ? (
          <EmptyState title="No documents match" />
        ) : (
          <Table headers={["Document", "Category", "Entity / brand", "Tax year", "Status", "Review", "Access", "Expires", ""]}>
            {documents.map((d) => (
              <tr key={d.id}>
                <Td>
                  {d.storageStatus === "AVAILABLE" || d.storageStatus === "ARCHIVED" || d.storageStatus === "QUARANTINED" ? (
                    <a href={`/api/admin/accounting/documents/${d.id}/download`} className="underline">
                      {d.title}
                    </a>
                  ) : (
                    d.title
                  )}
                  <span className="block text-xs text-white/40">
                    {d.fileName} · v{d.currentVersion}
                    {d.quarantineReason ? ` · ${d.quarantineReason}` : ""}
                  </span>
                  {d.storageStatus === "AVAILABLE" ? (
                    <a href={`/api/admin/accounting/documents/${d.id}/download?preview=1`} target="_blank" rel="noreferrer" className="text-xs text-white/50 underline">
                      Preview
                    </a>
                  ) : null}
                </Td>
                <Td>
                  {DOCUMENT_CATEGORY_LABELS[d.category]}
                  {d.restricted ? (
                    <span className="block text-xs text-amber-100">{d.sharedWithAccountant ? "Restricted · shared with accountant" : "Restricted"}</span>
                  ) : null}
                </Td>
                <Td>{[d.legalEntity?.proposedName, d.brand?.name].filter(Boolean).join(" / ") || "Unassigned"}</Td>
                <Td>{d.taxYear ?? "—"}</Td>
                <Td>
                  <StatusBadge value={d.storageStatus} />
                </Td>
                <Td>
                  <StatusBadge value={d.reviewStatus} />
                </Td>
                <Td>
                  {d.restricted ? (
                    <form action={updateDocumentAction}>
                      <input type="hidden" name="returnTo" value={RETURN} />
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="intent" value="share" />
                      {!d.sharedWithAccountant ? <input type="hidden" name="sharedWithAccountant" value="on" /> : null}
                      <button className={secondaryButtonClass} type="submit">
                        {d.sharedWithAccountant ? "Stop sharing" : "Share with accountant"}
                      </button>
                    </form>
                  ) : (
                    "Within entity scope"
                  )}
                </Td>
                <Td>{isoDate(d.expiresAt) || "—"}</Td>
                <Td>
                  <div className="flex flex-col gap-1">
                    <Link href={`${RETURN}?edit=${d.id}`} className={secondaryButtonClass}>
                      Details
                    </Link>
                    {d.storageStatus === "QUARANTINED" ? (
                      <form action={updateDocumentAction}>
                        <input type="hidden" name="returnTo" value={RETURN} />
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="intent" value="release" />
                        <button className={secondaryButtonClass} type="submit">
                          Release from quarantine
                        </button>
                      </form>
                    ) : null}
                    <form action={updateDocumentAction}>
                      <input type="hidden" name="returnTo" value={RETURN} />
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="intent" value={d.storageStatus === "ARCHIVED" ? "restore" : "archive"} />
                      <button className={secondaryButtonClass} type="submit">
                        {d.storageStatus === "ARCHIVED" ? "Restore" : "Archive"}
                      </button>
                    </form>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {editing ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title={`Document details: ${editing.title}`}>
            <form action={updateDocumentAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="returnTo" value={`${RETURN}?edit=${editing.id}`} />
              <input type="hidden" name="id" value={editing.id} />
              <input type="hidden" name="intent" value="update" />
              <Field label="Title">
                <input name="title" defaultValue={editing.title} className={inputClass} />
              </Field>
              <Field label="Category">
                <Select name="category" options={categoryOptions} defaultValue={editing.category} />
              </Field>
              <EntityBrandFields options={options} entityDefault={editing.legalEntityId} brandDefault={editing.brandId} />
              <Field label="Tax year">
                <input name="taxYear" defaultValue={editing.taxYear ?? ""} className={inputClass} />
              </Field>
              <Field label="Related transaction">
                <Select
                  name="transactionId"
                  defaultValue={editing.transactionId}
                  placeholder="None"
                  options={transactions.map((t) => ({ value: t.id, label: `${isoDate(t.transactionDate)} ${t.counterparty ?? ""} ${t.amount.toFixed(2)}` }))}
                />
              </Field>
              <Field label="Review status">
                <Select
                  name="reviewStatus"
                  defaultValue={editing.reviewStatus}
                  options={["NOT_REVIEWED", "IN_REVIEW", "REVIEWED", "NEEDS_CHANGES"].map((v) => ({ value: v, label: labelize(v) }))}
                />
              </Field>
              <Field label="Expiration date">
                <input type="date" name="expiresAt" defaultValue={isoDate(editing.expiresAt)} className={inputClass} />
              </Field>
              <Field label="Renewal reminder">
                <input type="date" name="renewalReminderAt" defaultValue={isoDate(editing.renewalReminderAt)} className={inputClass} />
              </Field>
              <Field label="Retention policy">
                <input name="retentionPolicy" defaultValue={editing.retentionPolicy ?? ""} className={inputClass} />
              </Field>
              <label className="flex items-center gap-2 text-sm text-white/70">
                <input type="checkbox" name="restricted" defaultChecked={editing.restricted} /> Restrict from accountants
              </label>
              <button className={buttonClass} type="submit">
                Save document
              </button>
            </form>
            <form action={uploadDocumentAction} encType="multipart/form-data" className="mt-5 flex flex-wrap items-end gap-2 border-t border-white/10 pt-4">
              <input type="hidden" name="returnTo" value={`${RETURN}?edit=${editing.id}`} />
              <input type="hidden" name="versionOfDocumentId" value={editing.id} />
              <input type="hidden" name="category" value={editing.category} />
              <Field label="Upload new version">
                <input type="file" name="file" required className={inputClass} />
              </Field>
              <button className={buttonClass} type="submit">
                Upload version
              </button>
            </form>
          </Card>
          <div className="space-y-6">
            <Card title="Versions">
              <ul className="space-y-1 text-sm">
                <li>
                  v{editing.currentVersion} · {editing.fileName} · current
                </li>
                {editing.versions.map((v) => (
                  <li key={v.id}>
                    <a href={`/api/admin/accounting/documents/${editing.id}/download?version=${v.version}`} className="underline">
                      v{v.version} · {v.fileName}
                    </a>{" "}
                    · {v.createdAt.toLocaleString()}
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Access history">
              {editing.accessLogs.length === 0 ? (
                <EmptyState title="No downloads recorded" />
              ) : (
                <ul className="space-y-1 text-sm text-white/70">
                  {editing.accessLogs.map((l) => (
                    <li key={l.id}>
                      {l.createdAt.toLocaleString()} · {l.actorType} · {l.action}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}
    </>
  );
}
