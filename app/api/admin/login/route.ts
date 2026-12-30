import { NextResponse } from "next/server";
import { ADMIN_ACCESS_COOKIE, adminCookieSecure } from "@/lib/admin-cookie";
import { ADMIN_SESSION_MAX_AGE_SEC } from "@/lib/admin-session";
import { issueAdminSession } from "@/lib/admin-session-store";
import { adminMfaRequiredAtLogin, verifyAdminSecondFactor } from "@/lib/admin-mfa";
import { timingSafeUtf8Equal } from "@/lib/crypto-buffer";
import { ensureAdminPlatformUser } from "@/lib/platform/identity/link-legacy";
import { getClientIp, isRateLimitedAsync } from "@/lib/permissions/rate-limit";
import { resolveAdminAccessCode } from "@/lib/resolve-admin-access-code";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function deny(error: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status, headers: NO_STORE });
}

async function slowDown() {
  await new Promise((r) => setTimeout(r, 250 + Math.floor(Math.random() * 200)));
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limits = { failClosed: true };
  if (
    (await isRateLimitedAsync(ip, { scope: "admin-login", max: 8, windowMs: 15 * 60_000, ...limits })) ||
    (await isRateLimitedAsync(ip, { scope: "admin-login-burst", max: 3, windowMs: 60_000, ...limits }))
  ) {
    return deny("Too many attempts. Try again later.", 429);
  }

  let body: { code?: unknown; otp?: unknown };
  try {
    body = (await req.json()) as { code?: unknown; otp?: unknown };
  } catch {
    return deny("Invalid request.", 400);
  }

  const expected = resolveAdminAccessCode()?.trim();
  const provided = typeof body.code === "string" ? body.code.trim().slice(0, 256) : "";

  if (!expected) {
    console.error("[admin-login] Owner login is not configured in this environment.");
    return deny("Admin login is unavailable. Contact the site administrator.", 503);
  }

  if (!timingSafeUtf8Equal(provided, expected)) {
    await slowDown();
    return deny("Invalid code.", 401);
  }

  let mfaVerified = false;
  if (await adminMfaRequiredAtLogin()) {
    const otp = typeof body.otp === "string" ? body.otp.trim().slice(0, 32) : "";
    if (!otp) return deny("Enter the code from your authenticator app or a recovery code.", 401, { mfaRequired: true });
    if (
      (await isRateLimitedAsync(ip, { scope: "admin-login-mfa", max: 5, windowMs: 15 * 60_000, ...limits })) ||
      !(await verifyAdminSecondFactor(otp))
    ) {
      await slowDown();
      return deny("Invalid authenticator or recovery code.", 401, { mfaRequired: true });
    }
    mfaVerified = true;
  }

  let sessionToken: string | null = null;
  try {
    sessionToken = await issueAdminSession({ mfaVerified });
  } catch (error) {
    console.error("[admin-login] Session could not be created.", error instanceof Error ? error.name : "error");
  }
  if (!sessionToken) {
    return deny("Admin login is unavailable. Contact the site administrator.", 503);
  }

  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  res.cookies.set(ADMIN_ACCESS_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: adminCookieSecure(req),
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SEC,
  });

  try {
    await ensureAdminPlatformUser();
  } catch (error) {
    console.error("[admin-login] ensureAdminPlatformUser failed:", error instanceof Error ? error.name : "error");
  }

  return res;
}
