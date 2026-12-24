import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { RequestCenter } from "@/components/business-accounting/RequestCenter";
import { loadScopeOptions } from "@/components/business-accounting/selectors";
import { buttonClass, Card, EmptyState, Field, Flash, inputClass, PageHeader, StatusBadge, Table, Td, secondaryButtonClass } from "@/components/business-accounting/ui";
import type { AccountantScope } from "@/lib/business-accounting/access";
import {
  endAccountantSessionsAction,
  inviteAccountantAction,
  revokeAccountantAction,
  updateGrantsAction,
} from "@/lib/business-accounting/actions";
import { accountantInvitationsEnabled } from "@/lib/business-accounting/accountant-access";
import { isoDate } from "@/lib/business-accounting/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accountant access · Accounting · Admin", robots: { index: false, follow: false } };

const ownerScope: AccountantScope = { kind: "owner", accountantId: null, unrestricted: true, entityIds: [], brandIds: [], includeUnassigned: true, hasGrants: false };

const permissionLabels: Array<[string, string]> = [
  ["canViewInvoices", "View invoices"],
  ["canViewPayments", "View payments"],
  ["canViewExpenses", "View expenses"],
  ["canViewTransactions", "View transactions"],
  ["canDownloadDocuments", "Download documents"],
  ["canExportReports", "Export reports"],
  ["canAddAccountingNotes", "Write review notes"],
  ["canUploadReceipts", "Upload receipts"],
  ["canViewProjectFinancials", "View project financials"],
  ["canEditExpenseCategories", "Edit expense categories"],
  ["canCreateExpenses", "Create expenses"],
  ["canEditExpenses", "Edit expenses"],
];

export default async function AccountantAccessPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const invite = typeof sp.invite === "string" && sp.invite.startsWith("/accountant/invite/") ? sp.invite : null;
  const [options, accountants, invitations, audit] = await Promise.all([
    loadScopeOptions(),
    prisma.accountantAccess.findMany({
      orderBy: { createdAt: "desc" },
      include: { permissions: true, entityGrants: { include: { legalEntity: true, brand: true } } },
    }),
    prisma.accountantInvitation.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.accountantAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

  return (
    <>
      <PageHeader
        title="Accountant access and review"
        description="Invite individual accountants and limit each account to selected entities or brands. New invitations start with read-only permissions. Invitation links are not emailed; share them directly."
        actions={
          <Link href="/accountant" className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
            Open accountant portal
          </Link>
        }
      />
      <Flash searchParams={sp} />
      {invite ? (
        <Card title="Invitation link">
          <p className="text-sm text-white/70">Copy this link and send it to the accountant through a channel you trust.</p>
          <code className="mt-2 block break-all rounded-lg border border-white/10 bg-black/40 p-3 text-xs text-white">{invite}</code>
        </Card>
      ) : null}

      <Card title="Invite an accountant">
        {!accountantInvitationsEnabled() ? (
          <EmptyState title="Accountant invitations are disabled in restricted release mode" />
        ) : options.entities.length + options.brands.length === 0 ? (
          <EmptyState title="Create a business entity or brand before inviting an accountant" />
        ) : (
          <form action={inviteAccountantAction} className="grid gap-3 sm:grid-cols-2">
            <Field label="Accountant email">
              <input type="email" name="email" required className={inputClass} />
            </Field>
            <Field label="Invitation expires after (days)">
              <input name="expiresInDays" type="number" min={1} max={30} defaultValue={7} className={inputClass} />
            </Field>
            <fieldset>
              <legend className="text-xs uppercase tracking-wider text-white/60">Legal entities</legend>
              {options.entities.length === 0 ? <p className="mt-1 text-xs text-white/40">No legal entities</p> : null}
              {options.entities.map((e) => (
                <label key={e.value} className="mt-1 flex items-center gap-2 text-sm text-white/75">
                  <input type="checkbox" name="legalEntityIds" value={e.value} /> {e.label}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend className="text-xs uppercase tracking-wider text-white/60">Brands (optional restriction)</legend>
              {options.brands.map((b) => (
                <label key={b.value} className="mt-1 flex items-center gap-2 text-sm text-white/75">
                  <input type="checkbox" name="brandIds" value={b.value} /> {b.label}
                </label>
              ))}
            </fieldset>
            <button className={buttonClass} type="submit">
              Create invitation
            </button>
          </form>
        )}
      </Card>

      <Card title="Accountant accounts">
        {accountants.length === 0 ? (
          <EmptyState title="No accountant accounts" />
        ) : (
          <div className="space-y-4">
            {accountants.map((a) => (
              <details key={a.id} className="rounded-xl border border-white/10 p-4">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="text-white">{a.email}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-white/50">
                    {a.isActive && !a.revokedAt ? <StatusBadge value="ACTIVE" /> : <StatusBadge value="REVOKED" tone="bad" />}
                    {a.totpEnabled ? <StatusBadge value="MFA ENABLED" /> : <StatusBadge value="MFA OFF" />}
                    <span>
                      {a.entityGrants.length
                        ? a.entityGrants.map((g) => g.legalEntity?.proposedName ?? g.brand?.name ?? (g.includeUnassigned ? "Unassigned records" : "")).filter(Boolean).join(", ")
                        : "Legacy access: unassigned records only"}
                    </span>
                    {a.accessExpiresAt ? <span>Expires {isoDate(a.accessExpiresAt)}</span> : null}
                  </span>
                </summary>
                <form action={updateGrantsAction} className="mt-4 grid gap-4 lg:grid-cols-3">
                  <input type="hidden" name="id" value={a.id} />
                  <fieldset>
                    <legend className="text-xs uppercase tracking-wider text-white/60">Entities</legend>
                    {options.entities.map((e) => (
                      <label key={e.value} className="mt-1 flex items-center gap-2 text-sm text-white/75">
                        <input type="checkbox" name="legalEntityIds" value={e.value} defaultChecked={a.entityGrants.some((g) => g.legalEntityId === e.value)} /> {e.label}
                      </label>
                    ))}
                    <label className="mt-2 flex items-center gap-2 text-sm text-white/75">
                      <input type="checkbox" name="includeUnassigned" defaultChecked={a.entityGrants.some((g) => g.includeUnassigned)} /> Include unassigned legacy records
                    </label>
                  </fieldset>
                  <fieldset>
                    <legend className="text-xs uppercase tracking-wider text-white/60">Brand restrictions</legend>
                    {options.brands.map((b) => (
                      <label key={b.value} className="mt-1 flex items-center gap-2 text-sm text-white/75">
                        <input type="checkbox" name="brandIds" value={b.value} defaultChecked={a.entityGrants.some((g) => g.brandId === b.value)} /> {b.label}
                      </label>
                    ))}
                  </fieldset>
                  <fieldset>
                    <legend className="text-xs uppercase tracking-wider text-white/60">Permissions</legend>
                    <div className="grid grid-cols-2 gap-1">
                      {permissionLabels.map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2 text-xs text-white/75">
                          <input
                            type="checkbox"
                            name={key}
                            defaultChecked={Boolean(a.permissions?.[key as keyof NonNullable<typeof a.permissions>])}
                          />{" "}
                          {label}
                        </label>
                      ))}
                    </div>
                    <Field label="Access expires">
                      <input type="date" name="accessExpiresAt" defaultValue={isoDate(a.accessExpiresAt)} className={inputClass} />
                    </Field>
                  </fieldset>
                  <div className="lg:col-span-3">
                    <button className={buttonClass} type="submit">
                      Save access
                    </button>
                  </div>
                </form>
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={endAccountantSessionsAction}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className={secondaryButtonClass} type="submit">
                      End active sessions
                    </button>
                  </form>
                  {a.isActive ? (
                    <form action={revokeAccountantAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className={secondaryButtonClass} type="submit">
                        Revoke access
                      </button>
                    </form>
                  ) : null}
                </div>
                <p className="mt-2 text-xs text-white/40">Last login: {a.lastLoginAt ? a.lastLoginAt.toLocaleString() : "never"}</p>
              </details>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Invitations">
          {invitations.length === 0 ? (
            <EmptyState title="No invitations" />
          ) : (
            <Table headers={["Email", "Created", "Expires", "State"]}>
              {invitations.map((i) => (
                <tr key={i.id}>
                  <Td>{i.email}</Td>
                  <Td>{isoDate(i.createdAt)}</Td>
                  <Td>{isoDate(i.expiresAt)}</Td>
                  <Td>{i.revokedAt ? "Revoked" : i.acceptedAt ? "Accepted" : i.expiresAt < new Date() ? "Expired" : "Pending"}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="Access audit log">
          {audit.length === 0 ? (
            <EmptyState title="No audit entries" />
          ) : (
            <ul className="max-h-96 space-y-1 overflow-y-auto text-xs text-white/65">
              {audit.map((l) => (
                <li key={l.id}>
                  {l.createdAt.toLocaleString()} · {l.actorType} · {l.action}
                  {l.entityType ? ` · ${l.entityType}` : ""}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <section className="space-y-4">
        <h2 className="font-display text-2xl text-white">Accountant review requests</h2>
        <RequestCenter scope={ownerScope} returnTo="/admin/accounting/accountant" viewer="owner" />
      </section>
    </>
  );
}
