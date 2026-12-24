"use client";

import { useActionState } from "react";
import { buttonClass, Card, inputClass, secondaryButtonClass } from "@/components/business-accounting/ui";
import {
  cancelMfaEnrollmentAction,
  confirmMfaEnrollmentAction,
  disableMfaAction,
  regenerateRecoveryCodesAction,
  signOutOtherSessionsAction,
  startMfaEnrollmentAction,
  type SecurityActionState,
} from "./actions";

type Props = {
  status: { enrolled: boolean; pending: boolean; enforced: boolean; recoveryCodesRemaining: number };
  activeSessions: number;
  pending: { secret: string; uri: string } | null;
};

function Message({ state }: { state: SecurityActionState }) {
  if (!state.ok && !state.error) return null;
  return (
    <p
      role="status"
      className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
        state.error ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-emerald-400/30 bg-emerald-500/10 text-emerald-100"
      }`}
    >
      {state.error ?? state.ok}
    </p>
  );
}

function RecoveryCodes({ codes }: { codes?: string[] }) {
  if (!codes?.length) return null;
  return (
    <div className="mt-4 rounded-lg border border-amber-300/30 bg-amber-500/10 p-4">
      <p className="text-sm text-amber-100">
        Save these recovery codes somewhere safe now. Each works once, and they will not be shown again.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm text-white">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

function CodeField({ label }: { label: string }) {
  return (
    <label className="text-xs uppercase tracking-wider text-white/60">
      {label}
      <input name="code" autoComplete="one-time-code" required maxLength={32} className={inputClass} />
    </label>
  );
}

export default function SecurityClient({ status, activeSessions, pending }: Props) {
  const [startState, start, starting] = useActionState(startMfaEnrollmentAction, {});
  const [cancelState, cancel] = useActionState(cancelMfaEnrollmentAction, {});
  const [confirmState, confirm, confirming] = useActionState(confirmMfaEnrollmentAction, {});
  const [regenState, regenerate, regenerating] = useActionState(regenerateRecoveryCodesAction, {});
  const [disableState, disable, disabling] = useActionState(disableMfaAction, {});
  const [sessionsState, signOutOthers, signingOut] = useActionState(signOutOtherSessionsAction, {});

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-16">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-white/45">Settings</p>
        <h1 className="mt-2 font-display text-3xl text-white">Security</h1>
        <p className="mt-2 max-w-3xl text-sm text-white/60">
          Owner sign-in protection and active sessions. Sessions end after 2 hours of inactivity or 8 hours in total.
        </p>
      </header>

      <Card title="Authenticator app">
        <p className="text-sm text-white/70">
          {status.enrolled
            ? status.enforced
              ? "Enrolled and required at sign-in."
              : "Enrolled. Sign-in does not require it yet; enforcement is switched on separately after recovery is confirmed."
            : "Not enrolled."}
        </p>

        {status.enrolled ? (
          <div className="mt-4 space-y-5">
            <p className="text-sm text-white/55">Recovery codes remaining: {status.recoveryCodesRemaining}</p>
            <form action={regenerate} className="flex flex-wrap items-end gap-3">
              <CodeField label="Authenticator or recovery code" />
              <button type="submit" className={buttonClass} disabled={regenerating}>
                Generate new recovery codes
              </button>
            </form>
            <Message state={regenState} />
            <RecoveryCodes codes={regenState.recoveryCodes} />
            <form action={disable} className="flex flex-wrap items-end gap-3">
              <CodeField label="Authenticator or recovery code" />
              <button type="submit" className={secondaryButtonClass} disabled={disabling}>
                Remove authenticator
              </button>
            </form>
            <Message state={disableState} />
          </div>
        ) : pending ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-white/70">Add this setup key to your authenticator app, then enter the 6-digit code it shows.</p>
            <p className="break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-sm text-white">{pending.secret}</p>
            <p className="break-all text-xs text-white/45">{pending.uri}</p>
            <form action={confirm} className="flex flex-wrap items-end gap-3">
              <CodeField label="Authenticator code" />
              <button type="submit" className={buttonClass} disabled={confirming}>
                Confirm
              </button>
            </form>
            <form action={cancel}>
              <button type="submit" className={secondaryButtonClass}>
                Cancel setup
              </button>
            </form>
            <Message state={confirmState.error ? confirmState : cancelState} />
          </div>
        ) : (
          <form action={start} className="mt-4">
            <button type="submit" className={buttonClass} disabled={starting}>
              Set up authenticator
            </button>
            <Message state={startState} />
          </form>
        )}
        {confirmState.recoveryCodes ? (
          <>
            <Message state={confirmState} />
            <RecoveryCodes codes={confirmState.recoveryCodes} />
          </>
        ) : null}
      </Card>

      <Card title="Sessions">
        <p className="text-sm text-white/70">Active owner sessions: {activeSessions}</p>
        <form action={signOutOthers} className="mt-4">
          <button type="submit" className={buttonClass} disabled={signingOut}>
            Sign out all other sessions
          </button>
        </form>
        <Message state={sessionsState} />
      </Card>
    </div>
  );
}
