import { createHmac } from "node:crypto";
import { timingSafeEqual } from "@/lib/crypto-buffer";

/** Absolute session lifetime. */
export const ADMIN_SESSION_MAX_AGE_SEC = 60 * 60 * 8;
const COOKIE_VERSION = "v2";

export function getAdminSigningSecret(): string | null {
  const dedicated = process.env.ADMIN_SESSION_SECRET?.trim();
  if (dedicated) {
    if (dedicated.length < 32) {
      console.error(
        "ADMIN_SESSION_SECRET must be at least 32 characters. Admin sessions will not be issued until it is updated."
      );
      return null;
    }
    return dedicated;
  }

  // Deployed environments must use a dedicated secret — never derive it from the access code.
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV || process.env.VERCEL === "1") {
    console.error(
      "ADMIN_SESSION_SECRET is required outside local development. Admin sessions will not be issued until it is set."
    );
    return null;
  }

  const accessCode = process.env.ADMIN_ACCESS_CODE?.trim();
  if (!accessCode) return null;

  // Local development only: derive a server-only secret from the access code.
  return createHmac("sha256", "brightline-admin-session-v1")
    .update(accessCode)
    .digest("hex");
}

/**
 * Signs `v2.<exp>.<sid>`. The session id must also exist server-side; see
 * `lib/admin-session-store.ts`. A valid signature alone is not authorization.
 */
export function signAdminSessionToken(sid: string, expSec: number): string | null {
  const secret = getAdminSigningSecret();
  if (!secret || !/^[A-Za-z0-9_-]{32,}$/.test(sid)) return null;
  const payload = `${COOKIE_VERSION}.${expSec}.${sid}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

/** Signature and expiry check only. Returns the session id carried by the token. */
export function readAdminSessionClaims(raw: string | null | undefined): { sid: string; exp: number } | null {
  const token = raw?.trim();
  if (!token) return null;

  const secret = getAdminSigningSecret();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== COOKIE_VERSION) return null;

  const exp = Number(parts[1]);
  if (!Number.isInteger(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  const sid = parts[2] ?? "";
  if (!/^[A-Za-z0-9_-]{32,}$/.test(sid)) return null;

  const payload = `${parts[0]}.${parts[1]}.${sid}`;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const provided = parts[3] ?? "";

  try {
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length) return null;
    return timingSafeEqual(a, b) ? { sid, exp } : null;
  } catch {
    return null;
  }
}

/** Cheap pre-check used by the proxy. Route handlers and pages validate the server-side session. */
export function verifyAdminSessionToken(raw: string | null | undefined): boolean {
  return readAdminSessionClaims(raw) !== null;
}
