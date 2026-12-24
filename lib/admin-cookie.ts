/**
 * Admin session cookie parsing — no `next/headers` so this is safe to import from
 * `proxy.ts` (Next.js proxy) without bundling server-only APIs.
 */
import { verifyAdminSessionToken } from "@/lib/admin-session";

export const ADMIN_ACCESS_COOKIE = "admin_access";

/**
 * `Secure` cookies are not stored over HTTP. Deployments on Vercel are always HTTPS;
 * a local `next start` smoke test is often HTTP — use x-forwarded-proto / URL when present.
 */
export function adminCookieSecure(req: Request): boolean {
  if (process.env.VERCEL === "1") return true;
  if (process.env.NODE_ENV !== "production") return false;
  const forwarded = req.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeCookieValue(raw: string): string {
  let v = raw.trim();
  if (v.length >= 2) {
    const q = v[0];
    if ((q === '"' || q === "'") && v.endsWith(q)) {
      v = v.slice(1, -1);
    }
  }
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export function adminCookieIndicatesAccess(value: string | undefined | null): boolean {
  if (value == null) return false;
  return verifyAdminSessionToken(normalizeCookieValue(value));
}

/** Raw cookie value from Cookie header or `cookies().get()` (may be quoted / encoded). */
export function adminAccessCookieValueMatches(raw: string): boolean {
  return verifyAdminSessionToken(normalizeCookieValue(raw));
}

/** Normalized `admin_access` values from a Cookie header (a browser may send more than one). */
export function adminAccessCookieValues(cookieHeader: string | null): string[] {
  if (!cookieHeader) return [];
  const values: string[] = [];
  for (const p of cookieHeader.split(";").map((part) => part.trim())) {
    const eq = p.indexOf("=");
    if (eq === -1) continue;
    if (p.slice(0, eq).trim() === ADMIN_ACCESS_COOKIE) values.push(normalizeCookieValue(p.slice(eq + 1)));
  }
  return values;
}

export function normalizeAdminCookieValue(raw: string): string {
  return normalizeCookieValue(raw);
}

export function parseAdminAccessCookieHeader(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  const parts = cookieHeader.split(";").map((p) => p.trim());
  for (const p of parts) {
    const eq = p.indexOf("=");
    if (eq === -1) continue;
    const name = p.slice(0, eq).trim();
    const value = normalizeCookieValue(p.slice(eq + 1));
    if (name === ADMIN_ACCESS_COOKIE && verifyAdminSessionToken(value)) return true;
  }
  return false;
}
