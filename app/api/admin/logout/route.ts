import { NextResponse } from "next/server";
import { ADMIN_ACCESS_COOKIE, adminCookieSecure } from "@/lib/admin-cookie";
import { adminSessionTokenFromRequest } from "@/lib/admin-auth";
import { revokeAdminSessionToken } from "@/lib/admin-session-store";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token = adminSessionTokenFromRequest(req);
  let revoked = true;
  try {
    await revokeAdminSessionToken(token, "logout");
  } catch (error) {
    revoked = false;
    console.error("[admin-logout] Session revocation failed.", error instanceof Error ? error.name : "error");
  }

  const res = NextResponse.json(
    revoked ? { ok: true } : { ok: false, error: "Signed out on this device, but the server session could not be closed." },
    { status: revoked ? 200 : 503, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
  res.cookies.set(ADMIN_ACCESS_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: adminCookieSecure(req),
    path: "/",
    maxAge: 0,
  });
  return res;
}
