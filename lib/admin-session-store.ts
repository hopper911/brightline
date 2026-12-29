import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ADMIN_SESSION_MAX_AGE_SEC, readAdminSessionClaims, signAdminSessionToken } from "@/lib/admin-session";

/** Sessions end after this much inactivity even before the absolute lifetime. */
export const ADMIN_SESSION_IDLE_SEC = 60 * 60 * 2;
const TOUCH_INTERVAL_MS = 5 * 60_000;

function sessionKey(sid: string): string {
  return createHash("sha256").update(`admin-session:${sid}`).digest("hex");
}

/** Creates a server-side owner session and returns the signed cookie value. */
export async function issueAdminSession(options: { mfaVerified?: boolean } = {}): Promise<string | null> {
  const sid = randomBytes(32).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE_SEC;
  const token = signAdminSessionToken(sid, exp);
  if (!token) return null;
  await prisma.adminSession.create({
    data: { id: sessionKey(sid), expiresAt: new Date(exp * 1000), mfaVerified: options.mfaVerified === true },
  });
  await prisma.adminSession
    .deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60_000) } } })
    .catch(() => undefined);
  return token;
}

/** Full check: valid signature, live server-side session, not revoked, not idle. Fails closed. */
export async function validateAdminSessionToken(raw: string | null | undefined): Promise<boolean> {
  const claims = readAdminSessionClaims(raw);
  if (!claims) return false;
  try {
    const id = sessionKey(claims.sid);
    const row = await prisma.adminSession.findUnique({ where: { id } });
    const now = Date.now();
    if (!row || row.revokedAt || row.expiresAt.getTime() <= now) return false;
    if (now - row.lastSeenAt.getTime() > ADMIN_SESSION_IDLE_SEC * 1000) {
      await prisma.adminSession
        .updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "idle" } })
        .catch(() => undefined);
      return false;
    }
    if (now - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await prisma.adminSession.update({ where: { id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
    }
    return true;
  } catch (error) {
    console.error("[admin-session] validation failed; denying access", error instanceof Error ? error.name : "error");
    return false;
  }
}

export async function revokeAdminSessionToken(raw: string | null | undefined, reason = "logout"): Promise<void> {
  const claims = readAdminSessionClaims(raw);
  if (!claims) return;
  await prisma.adminSession.updateMany({
    where: { id: sessionKey(claims.sid), revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
}

/** Revokes every owner session, optionally keeping the caller's current session. */
export async function revokeAllAdminSessions(reason: string, keepToken?: string | null): Promise<number> {
  const keep = keepToken ? readAdminSessionClaims(keepToken) : null;
  const result = await prisma.adminSession.updateMany({
    where: { revokedAt: null, ...(keep ? { id: { not: sessionKey(keep.sid) } } : {}) },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
  return result.count;
}

export async function markAdminSessionMfaVerified(raw: string | null | undefined): Promise<void> {
  const claims = readAdminSessionClaims(raw);
  if (!claims) return;
  await prisma.adminSession.updateMany({ where: { id: sessionKey(claims.sid), revokedAt: null }, data: { mfaVerified: true } });
}
