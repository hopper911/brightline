import { cache } from "react";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { ADMIN_ACCESS_COOKIE, adminAccessCookieValues, normalizeAdminCookieValue } from "@/lib/admin-cookie";
import { validateAdminSessionToken } from "@/lib/admin-session-store";

async function anyValidSession(values: Array<string | null | undefined>): Promise<boolean> {
  for (const value of values) {
    if (value && (await validateAdminSessionToken(value))) return true;
  }
  return false;
}

/** The owner session cookie value from a request, if one is present. */
export function adminSessionTokenFromRequest(req: Request): string | null {
  try {
    const nx = req as NextRequest;
    if (nx.cookies && typeof nx.cookies.get === "function") {
      const raw = nx.cookies.get(ADMIN_ACCESS_COOKIE)?.value;
      if (raw) return normalizeAdminCookieValue(raw);
    }
  } catch {
    // fall through to header parse
  }
  return adminAccessCookieValues(req.headers.get("cookie"))[0] ?? null;
}

/**
 * Read admin cookie from the incoming Request (Route Handlers) and validate the
 * server-side session. Matches proxy.ts cookie parsing.
 */
export async function hasAdminAccessFromRequest(req: Request): Promise<boolean> {
  const values: string[] = [];
  try {
    const nx = req as NextRequest;
    if (nx.cookies && typeof nx.cookies.get === "function") {
      const raw = nx.cookies.get(ADMIN_ACCESS_COOKIE)?.value;
      if (raw) values.push(normalizeAdminCookieValue(raw));
    }
  } catch {
    // fall through to header parse
  }
  values.push(...adminAccessCookieValues(req.headers.get("cookie")));
  return anyValidSession([...new Set(values)]);
}

/**
 * Route Handlers: prefer reading the incoming Request, then fall back to
 * `cookies()` / `headers()` so auth matches the browser session even when
 * one API is inconsistent on some hosts.
 */
export async function authorizeAdminRequest(req: Request): Promise<boolean> {
  if (await hasAdminAccessFromRequest(req)) return true;
  return hasAdminAccess();
}

export async function getAdminSession() {
  const hasAccess = await hasAdminAccess();
  return hasAccess ? { user: { isAdmin: true } } : null;
}

/** Owner session cookie value for the current server request, if present. */
export async function currentAdminSessionToken(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(ADMIN_ACCESS_COOKIE)?.value;
  if (raw) return normalizeAdminCookieValue(raw);
  const h = await headers();
  return adminAccessCookieValues(h.get("cookie"))[0] ?? null;
}

/** Server components, layouts, and server actions. Memoized per render. */
export const hasAdminAccess = cache(async (): Promise<boolean> => {
  const h = await headers();
  const jar = await cookies();
  const jarVal = jar.get(ADMIN_ACCESS_COOKIE)?.value;
  const values = [...adminAccessCookieValues(h.get("cookie")), ...(jarVal ? [normalizeAdminCookieValue(jarVal)] : [])];
  return anyValidSession([...new Set(values)]);
});

export { adminCookieIndicatesAccess } from "@/lib/admin-cookie";
