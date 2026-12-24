import { getInvitationByToken } from "@/lib/business-accounting/accountant-access";
import { buttonClass, inputClass } from "@/components/business-accounting/ui";
import { acceptInvitationAction } from "./actions";

function invitationExpired(expiresAt: Date): boolean {
  return expiresAt.getTime() < Date.now();
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Accountant invitation", robots: { index: false, follow: false } };

export default async function AccountantInvitationPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const invitation = await getInvitationByToken(token);
  const error = typeof sp.error === "string" ? sp.error : null;

  let unavailable: string | null = null;
  if (!invitation) unavailable = "This invitation link is not valid.";
  else if (invitation.revokedAt) unavailable = "This invitation was revoked.";
  else if (invitation.acceptedAt) unavailable = "This invitation has already been used.";
  else if (invitationExpired(invitation.expiresAt)) unavailable = "This invitation has expired.";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <h1 className="font-display text-3xl text-white">Accountant invitation</h1>
      {unavailable ? (
        <p className="mt-4 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">{unavailable}</p>
      ) : (
        <form action={acceptInvitationAction} className="mt-6 space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <p className="text-sm text-white/65">
            Set a password for <span className="text-white">{invitation?.email}</span>. Access is limited to the businesses selected by the owner and starts read-only.
          </p>
          {error ? <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-100">{error}</p> : null}
          <input type="hidden" name="token" value={token} />
          <label className="block text-xs uppercase tracking-wider text-white/60">
            Password
            <input name="password" type="password" autoComplete="new-password" minLength={12} required className={inputClass} />
          </label>
          <label className="block text-xs uppercase tracking-wider text-white/60">
            Confirm password
            <input name="confirm" type="password" autoComplete="new-password" minLength={12} required className={inputClass} />
          </label>
          <p className="text-xs text-white/40">Use at least 12 characters.</p>
          <button type="submit" className={buttonClass}>
            Create accountant account
          </button>
        </form>
      )}
    </main>
  );
}
