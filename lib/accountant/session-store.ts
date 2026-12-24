import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ACCOUNTANT_SESSION_MAX_AGE_SEC } from "@/lib/accountant/constants";

/** Accountant sessions end after this much inactivity even before the absolute lifetime. */
export const ACCOUNTANT_SESSION_IDLE_SEC = 60 * 60 * 2;
const TOUCH_INTERVAL_MS = 5 * 60_000;

export function accountantSessionKey(sid: string): string {
  return createHash("sha256").update(`accountant-session:${sid}`).digest("hex");
}

/** Creates a server-side session row and returns the opaque session id for the token. */
export async function createAccountantSession(accountantAccessId: string): Promise<string> {
  const sid = randomBytes(32).toString("base64url");
  await prisma.accountantSession.create({
    data: {
      id: accountantSessionKey(sid),
      accountantAccessId,
      expiresAt: new Date(Date.now() + ACCOUNTANT_SESSION_MAX_AGE_SEC * 1000),
    },
  });
  await prisma.accountantSession
    .deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60_000) } } })
    .catch(() => undefined);
  return sid;
}

/** True only for a live, unrevoked, non-idle session that belongs to the account. Fails closed. */
export async function accountantSessionIsLive(sid: string, accountantAccessId: string): Promise<boolean> {
  try {
    const id = accountantSessionKey(sid);
    const row = await prisma.accountantSession.findUnique({ where: { id } });
    const now = Date.now();
    if (!row || row.accountantAccessId !== accountantAccessId) return false;
    if (row.revokedAt || row.expiresAt.getTime() <= now) return false;
    if (now - row.lastSeenAt.getTime() > ACCOUNTANT_SESSION_IDLE_SEC * 1000) {
      await prisma.accountantSession
        .updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } })
        .catch(() => undefined);
      return false;
    }
    if (now - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await prisma.accountantSession.update({ where: { id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
    }
    return true;
  } catch (error) {
    console.error("[accountant-session] validation failed; denying access", error instanceof Error ? error.name : "error");
    return false;
  }
}

export async function revokeAccountantSession(sid: string): Promise<void> {
  await prisma.accountantSession.updateMany({
    where: { id: accountantSessionKey(sid), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Revokes every session for an account, optionally keeping one (the caller's). */
export async function revokeAccountantSessionRows(accountantAccessId: string, keepSid?: string | null): Promise<number> {
  const result = await prisma.accountantSession.updateMany({
    where: {
      accountantAccessId,
      revokedAt: null,
      ...(keepSid ? { id: { not: accountantSessionKey(keepSid) } } : {}),
    },
    data: { revokedAt: new Date() },
  });
  return result.count;
}
