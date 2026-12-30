import { prisma } from "@/lib/prisma";
import type { AccountantScope } from "@/lib/business-accounting/access";
import { scopeWhere } from "@/lib/business-accounting/access";
import { createRequestAction, requestMessageAction } from "@/lib/business-accounting/actions";
import { REQUEST_TYPES } from "@/lib/business-accounting/accountant-access";
import { labelize } from "@/lib/business-accounting/constants";
import { isoDate } from "@/lib/business-accounting/money";
import { buttonClass, Card, EmptyState, Field, inputClass, Select, StatusBadge } from "./ui";
import { loadScopeOptions } from "./selectors";

export async function RequestCenter({ scope, returnTo, viewer }: { scope: AccountantScope; returnTo: string; viewer: "owner" | "accountant" }) {
  const [options, requests] = await Promise.all([
    loadScopeOptions(),
    prisma.accountantRequest.findMany({
      where: scopeWhere(scope, "brandId"),
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        messages: { orderBy: { createdAt: "asc" } },
        documents: { where: { storageStatus: "AVAILABLE" }, select: { id: true, title: true } },
        legalEntity: { select: { proposedName: true } },
        accountantAccess: { select: { email: true } },
      },
      take: 100,
    }),
  ]);
  const entities = scope.unrestricted ? options.entities : options.entities.filter((e) => scope.entityIds.includes(e.value));
  const brands = scope.unrestricted || scope.brandIds.length === 0 ? options.brands : options.brands.filter((b) => scope.brandIds.includes(b.value));
  const statusOptions =
    viewer === "owner"
      ? ["OPEN", "IN_PROGRESS", "WAITING_ON_OWNER", "RESOLVED", "CLOSED"]
      : ["OPEN", "IN_PROGRESS", "WAITING_ON_OWNER", "CLOSED"];

  return (
    <div className="space-y-6">
      <Card title="New request">
        <form action={createRequestAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input type="hidden" name="returnTo" value={returnTo} />
          <Field label="Request type">
            <Select name="requestType" required placeholder="Choose type" options={REQUEST_TYPES.map((t) => ({ value: t, label: labelize(t) }))} />
          </Field>
          <Field label="Title">
            <input name="title" required className={inputClass} />
          </Field>
          <Field label="Priority">
            <Select name="priority" defaultValue="NORMAL" options={["LOW", "NORMAL", "HIGH"].map((v) => ({ value: v, label: labelize(v) }))} />
          </Field>
          <Field label="Legal entity">
            <Select name="legalEntityId" options={entities} placeholder="Unassigned" />
          </Field>
          <Field label="Brand">
            <Select name="brandId" options={brands} placeholder="Unassigned" />
          </Field>
          <Field label="Due date">
            <input type="date" name="dueDate" className={inputClass} />
          </Field>
          <Field label="Assigned owner">
            <input name="assignedOwner" className={inputClass} />
          </Field>
          <Field label="Related record type">
            <Select
              name="relatedRecordType"
              placeholder="None"
              options={["Transaction", "Expense", "Invoice", "Payment", "Registration", "Document", "Asset"].map((v) => ({ value: v, label: v }))}
            />
          </Field>
          <Field label="Related record ID">
            <input name="relatedRecordId" className={inputClass} />
          </Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Requested information">
              <textarea name="requestedInformation" required rows={3} className={inputClass} />
            </Field>
          </div>
          <button className={buttonClass} type="submit">
            Submit request
          </button>
        </form>
      </Card>

      {requests.length === 0 ? (
        <EmptyState title="No requests" />
      ) : (
        requests.map((r) => (
          <Card key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-white/45">
                  {labelize(r.requestType)} · Priority {labelize(r.priority)}
                  {r.legalEntity ? ` · ${r.legalEntity.proposedName}` : ""}
                </p>
                <h3 className="mt-1 text-lg text-white">{r.title}</h3>
                <p className="mt-1 text-sm text-white/65">{r.requestedInformation}</p>
                <p className="mt-1 text-xs text-white/40">
                  {r.accountantAccess ? `Requested by ${r.accountantAccess.email}` : "Created by owner"}
                  {r.dueDate ? ` · Due ${isoDate(r.dueDate)}` : ""}
                  {r.assignedOwner ? ` · Assigned to ${r.assignedOwner}` : ""}
                  {r.relatedRecordType ? ` · ${r.relatedRecordType} ${r.relatedRecordId ?? ""}` : ""}
                </p>
              </div>
              <StatusBadge value={r.status} />
            </div>
            {r.documents.length ? (
              <ul className="mt-3 text-sm">
                {r.documents.map((d) => (
                  <li key={d.id}>
                    <a
                      className="underline"
                      href={`${viewer === "owner" ? "/api/admin/accounting/documents" : "/api/accountant/business-documents"}/${d.id}/download`}
                    >
                      {d.title}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            <ol className="mt-4 space-y-2 border-l border-white/10 pl-4 text-sm">
              {r.messages.map((m) => (
                <li key={m.id}>
                  <span className="text-xs text-white/40">
                    {m.createdAt.toLocaleString()} · {m.authorType}
                    {m.statusChange ? ` · status ${labelize(m.statusChange)}` : ""}
                  </span>
                  <p className="text-white/75">{m.body}</p>
                </li>
              ))}
            </ol>
            {r.resolution ? <p className="mt-3 text-sm text-emerald-100">Resolution: {r.resolution}</p> : null}
            <form action={requestMessageAction} className="mt-4 grid gap-2 sm:grid-cols-[1fr_180px_auto]">
              <input type="hidden" name="returnTo" value={returnTo} />
              <input type="hidden" name="id" value={r.id} />
              <input name="body" placeholder={viewer === "owner" ? "Reply or describe the resolution" : "Add to the discussion"} className={`${inputClass} mt-0`} />
              <Select name="status" placeholder="Keep status" options={statusOptions.map((v) => ({ value: v, label: labelize(v) }))} />
              <button className={buttonClass} type="submit">
                Update
              </button>
            </form>
          </Card>
        ))
      )}
    </div>
  );
}
