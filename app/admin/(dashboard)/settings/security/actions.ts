"use server";

import { revalidatePath } from "next/cache";
import { currentAdminSessionToken, hasAdminAccess } from "@/lib/admin-auth";
import {
  AdminMfaError,
  beginAdminMfaEnrollment,
  cancelAdminMfaEnrollment,
  confirmAdminMfaEnrollment,
  disableAdminMfa,
  regenerateAdminRecoveryCodes,
} from "@/lib/admin-mfa";
import { markAdminSessionMfaVerified, revokeAllAdminSessions } from "@/lib/admin-session-store";

export type SecurityActionState = { ok?: string; error?: string; recoveryCodes?: string[] };

const PATH = "/admin/settings/security";

async function guarded(work: () => Promise<SecurityActionState>): Promise<SecurityActionState> {
  if (!(await hasAdminAccess())) return { error: "Your session has ended. Sign in again." };
  try {
    return await work();
  } catch (error) {
    if (error instanceof AdminMfaError) return { error: error.message };
    console.error("[admin-security] action failed", error instanceof Error ? error.name : "error");
    return { error: "Something went wrong. Try again." };
  } finally {
    revalidatePath(PATH);
  }
}

const code = (formData: FormData) => String(formData.get("code") ?? "").trim().slice(0, 32);

async function endOtherSessions(reason: string) {
  return revokeAllAdminSessions(reason, await currentAdminSessionToken());
}

export async function startMfaEnrollmentAction(_prev: SecurityActionState): Promise<SecurityActionState> {
  return guarded(async () => {
    await beginAdminMfaEnrollment();
    return { ok: "Add the setup key to your authenticator app, then confirm with a code." };
  });
}

export async function cancelMfaEnrollmentAction(_prev: SecurityActionState): Promise<SecurityActionState> {
  return guarded(async () => {
    await cancelAdminMfaEnrollment();
    return { ok: "Setup cancelled." };
  });
}

export async function confirmMfaEnrollmentAction(_prev: SecurityActionState, formData: FormData): Promise<SecurityActionState> {
  return guarded(async () => {
    const recoveryCodes = await confirmAdminMfaEnrollment(code(formData));
    await markAdminSessionMfaVerified(await currentAdminSessionToken());
    await endOtherSessions("mfa_enrolled");
    return { ok: "Authenticator enrolled. Other sessions were signed out.", recoveryCodes };
  });
}

export async function regenerateRecoveryCodesAction(_prev: SecurityActionState, formData: FormData): Promise<SecurityActionState> {
  return guarded(async () => {
    const recoveryCodes = await regenerateAdminRecoveryCodes(code(formData));
    return { ok: "New recovery codes generated. Previous codes no longer work.", recoveryCodes };
  });
}

export async function disableMfaAction(_prev: SecurityActionState, formData: FormData): Promise<SecurityActionState> {
  return guarded(async () => {
    await disableAdminMfa(code(formData));
    await endOtherSessions("mfa_disabled");
    return { ok: "Authenticator removed. Other sessions were signed out." };
  });
}

export async function signOutOtherSessionsAction(_prev: SecurityActionState): Promise<SecurityActionState> {
  return guarded(async () => {
    const count = await endOtherSessions("owner_signout_others");
    return { ok: count === 1 ? "Signed out 1 other session." : `Signed out ${count} other sessions.` };
  });
}
