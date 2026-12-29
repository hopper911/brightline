import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { completeObligationAction, saveObligationAction } from "@/lib/business-accounting/actions";
import { EntityBrandFields, loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, Select, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import { labelize } from "@/lib/business-accounting/constants";
import { isoDate } from "@/lib/business-accounting/money";
export const dynamic = "force-dynamic";
export const metadata = { title: "Compliance · Accounting · Admin", robots: { index: false, follow: false } };
const RETURN = "/admin/accounting/compliance";
const views = [
  { value: "upcoming", label: "Upcoming deadlines" },
  { value: "overdue", label: "Overdue" },
  { value: "month", label: "Monthly calendar" },
  { value: "year", label: "Annual calendar" },
  { value: "completed", label: "Completed" },
  { value: "review", label: "Awaiting professional review" },
];
const types = ["Annual report", "Registration renewal", "Insurance renewal", "Business license", "Tax deadline (confirmed)", "Accountant document request", "Contract expiration", "Other"].map((v) => ({ value: v, label: v }));
const statuses = ["OPEN", "IN_PROGRESS", "COMPLETED", "AWAITING_PROFESSIONAL_REVIEW", "NOT_APPLICABLE"].map((v) => ({ value: v, label: labelize(v) }));
const applicability = [
  { value: "REQUIRED", label: "Required" },
  { value: "NOT_APPLICABLE", label: "Not applicable" },
  { value: "AWAITING_PROFESSIONAL_REVIEW", label: "Awaiting professional review" },
];

export default async function CompliancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const view = typeof sp.view === "string" ? sp.view : "upcoming";
  const editId = typeof sp.edit === "string" ? sp.edit : undefined;
  const monthParam = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : new Date().toISOString().slice(0, 7);
  const yearParam = typeof sp.year === "string" && /^\d{4}$/.test(sp.year) ? Number(sp.year) : new Date().getUTCFullYear();
  const now = new Date();

  const [options, all, editing, documents, registrations] = await Promise.all([
    loadScopeOptions(),
    prisma.complianceObligation.findMany({ orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }], include: { legalEntity: true, brand: true } }),
    editId ? prisma.complianceObligation.findUnique({ where: { id: editId } }) : null,
    prisma.businessDocument.findMany({ where: { storageStatus: "AVAILABLE" }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    prisma.businessRegistration.findMany({ where: { OR: [{ renewalDeadline: { not: null } }, { expirationDate: { not: null } }] }, include: { legalEntity: true } }),
  ]);

  const open = (o: (typeof all)[number]) => !["COMPLETED", "NOT_APPLICABLE"].includes(o.status);
  let rows = all;
  if (view === "upcoming") rows = all.filter((o) => open(o));
  if (view === "overdue") rows = all.filter((o) => open(o) && o.dueDate && o.dueDate < now);
  if (view === "completed") rows = all.filter((o) => o.status === "COMPLETED");
  if (view === "review") rows = all.filter((o) => o.status === "AWAITING_PROFESSIONAL_REVIEW" || o.applicability === "AWAITING_PROFESSIONAL_REVIEW");
  if (view === "month") rows = all.filter((o) => o.dueDate && isoDate(o.dueDate).startsWith(monthParam));
  if (view === "year") rows = all.filter((o) => o.dueDate && o.dueDate.getUTCFullYear() === yearParam);

  const reminders = all.filter((o) => {
    if (!open(o) || !o.dueDate || o.reminderDaysBefore == null) return false;
    const start = new Date(o.dueDate.getTime() - o.reminderDaysBefore * 86_400_000);
    return now >= start;
  });

  const monthDays = view === "month" ? new Date(Date.UTC(Number(monthParam.slice(0, 4)), Number(monthParam.slice(5, 7)), 0)).getUTCDate() : 0;

  return (
    <>
      <PageHeader
        title="Compliance calendar"
        description="Obligations, due dates, and recurrence are configured by you. Reminders appear in this application; no external notifications are sent."
      />
      <Flash searchParams={sp} />
      <nav className="flex flex-wrap gap-2" aria-label="Compliance views">
        {views.map((v) => (
          <Link
            key={v.value}
            href={`${RETURN}?view=${v.value}`}
            className={`rounded-lg border px-3 py-1.5 text-sm ${view === v.value ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/60 hover:text-white"}`}
          >
            {v.label}
          </Link>
        ))}
      </nav>
      {view === "month" ? (
        <form method="get" className="flex items-end gap-2">
          <input type="hidden" name="view" value="month" />
          <input type="month" name="month" defaultValue={monthParam} className={`${inputClass} w-auto`} />
          <button className={buttonClass} type="submit">
            Show month
          </button>
        </form>
      ) : null}
      {view === "year" ? (
        <form method="get" className="flex items-end gap-2">
          <input type="hidden" name="view" value="year" />
          <input name="year" defaultValue={yearParam} className={`${inputClass} w-28`} />
          <button className={buttonClass} type="submit">
            Show year
          </button>
        </form>
      ) : null}

      {reminders.length ? (
        <Card title="Reminders">
          <ul className="space-y-1 text-sm text-amber-100">
            {reminders.map((o) => (
              <li key={o.id}>
                {o.title} · due {isoDate(o.dueDate)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {view === "month" ? (
        <Card title={`Calendar · ${monthParam}`}>
          <div className="grid grid-cols-7 gap-1 text-xs">
            {Array.from({ length: monthDays }, (_, i) => {
              const day = `${monthParam}-${String(i + 1).padStart(2, "0")}`;
              const items = rows.filter((o) => isoDate(o.dueDate) === day);
              return (
                <div key={day} className="min-h-[64px] rounded border border-white/10 p-1">
                  <span className="text-white/40">{i + 1}</span>
                  {items.map((o) => (
                    <p key={o.id} className="mt-1 truncate rounded bg-white/10 px-1 text-white/80" title={o.title}>
                      {o.title}
                    </p>
                  ))}
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      {view === "year" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 12 }, (_, m) => {
            const items = rows.filter((o) => o.dueDate && o.dueDate.getUTCMonth() === m);
            return (
              <Card key={m} title={new Date(Date.UTC(yearParam, m, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" })}>
                {items.length === 0 ? <p className="text-xs text-white/40">No obligations</p> : (
                  <ul className="space-y-1 text-sm">
                    {items.map((o) => (
                      <li key={o.id}>
                        {isoDate(o.dueDate).slice(8)} · {o.title}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      ) : null}

      <Card title={views.find((v) => v.value === view)?.label ?? "Obligations"}>
        {rows.length === 0 ? (
          <EmptyState title="No obligations in this view" />
        ) : (
          <Table headers={["Obligation", "Type", "Entity", "Jurisdiction", "Applicability", "Due", "Recurrence", "Assigned", "Status", "Verified", ""]}>
            {rows.map((o) => {
              const overdue = open(o) && o.dueDate && o.dueDate < now;
              return (
                <tr key={o.id}>
                  <Td>
                    {o.title}
                    {o.officialReference ? (
                      <a href={o.officialReference} target="_blank" rel="noreferrer" className="block text-xs text-white/45 underline">
                        Official reference
                      </a>
                    ) : null}
                  </Td>
                  <Td>{o.obligationType}</Td>
                  <Td>{[o.legalEntity?.proposedName, o.brand?.name].filter(Boolean).join(" / ") || "—"}</Td>
                  <Td>{o.jurisdiction ?? "—"}</Td>
                  <Td>
                    <StatusBadge value={o.applicability} />
                  </Td>
                  <Td>
                    {isoDate(o.dueDate) || "—"} {overdue ? <StatusBadge value="OVERDUE" /> : null}
                  </Td>
                  <Td>{labelize(o.recurrence)}</Td>
                  <Td>{o.assignedPerson ?? "—"}</Td>
                  <Td>
                    <StatusBadge value={o.status} />
                  </Td>
                  <Td>{isoDate(o.lastVerifiedAt) || "—"}</Td>
                  <Td>
                    <div className="flex flex-col gap-1">
                      <Link href={`${RETURN}?view=${view}&edit=${o.id}`} className={secondaryButtonClass}>
                        Edit
                      </Link>
                      {open(o) ? (
                        <form action={completeObligationAction}>
                          <input type="hidden" name="returnTo" value={`${RETURN}?view=${view}`} />
                          <input type="hidden" name="id" value={o.id} />
                          <button className={secondaryButtonClass} type="submit">
                            Complete
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      {registrations.length ? (
        <Card title="Registration renewals">
          <ul className="space-y-1 text-sm">
            {registrations.map((r) => (
              <li key={r.id}>
                {r.registrationType} · {r.legalEntity.proposedName} · {r.jurisdiction} · renewal {isoDate(r.renewalDeadline ?? r.expirationDate)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card title={editing ? `Edit obligation: ${editing.title}` : "Add obligation"}>
        <form action={saveObligationAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="returnTo" value={`${RETURN}?view=${view}`} />
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <Field label="Title">
            <input name="title" required defaultValue={editing?.title ?? ""} className={inputClass} />
          </Field>
          <Field label="Obligation type">
            <Select name="obligationType" options={types} defaultValue={editing?.obligationType} required placeholder="Choose type" />
          </Field>
          <EntityBrandFields options={options} entityDefault={editing?.legalEntityId} brandDefault={editing?.brandId} />
          <Field label="Jurisdiction">
            <input name="jurisdiction" defaultValue={editing?.jurisdiction ?? ""} className={inputClass} />
          </Field>
          <Field label="Applicability">
            <Select name="applicability" options={applicability} defaultValue={editing?.applicability ?? "AWAITING_PROFESSIONAL_REVIEW"} />
          </Field>
          <Field label="Official reference URL">
            <input name="officialReference" defaultValue={editing?.officialReference ?? ""} className={inputClass} />
          </Field>
          <Field label="Due date">
            <input type="date" name="dueDate" defaultValue={isoDate(editing?.dueDate)} className={inputClass} />
          </Field>
          <Field label="Recurrence">
            <Select name="recurrence" defaultValue={editing?.recurrence ?? "NONE"} options={["NONE", "MONTHLY", "QUARTERLY", "ANNUAL"].map((v) => ({ value: v, label: labelize(v) }))} />
          </Field>
          <Field label="Assigned person">
            <input name="assignedPerson" defaultValue={editing?.assignedPerson ?? ""} className={inputClass} />
          </Field>
          <Field label="Status">
            <Select name="status" options={statuses} defaultValue={editing?.status ?? "OPEN"} />
          </Field>
          <Field label="Supporting evidence">
            <Select name="evidenceDocumentId" defaultValue={editing?.evidenceDocumentId} placeholder="None" options={documents.map((d) => ({ value: d.id, label: d.title }))} />
          </Field>
          <Field label="Last verified">
            <input type="date" name="lastVerifiedAt" defaultValue={isoDate(editing?.lastVerifiedAt)} className={inputClass} />
          </Field>
          <Field label="Remind this many days before">
            <input name="reminderDaysBefore" inputMode="numeric" defaultValue={editing?.reminderDaysBefore ?? ""} className={inputClass} />
          </Field>
          <Field label="Notes">
            <input name="notes" defaultValue={editing?.notes ?? ""} className={inputClass} />
          </Field>
          <div className="flex items-end">
            <button className={buttonClass} type="submit">
              Save obligation
            </button>
          </div>
        </form>
      </Card>
    </>
  );
}
