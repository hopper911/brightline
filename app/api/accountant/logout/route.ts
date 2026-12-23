import { NextResponse } from "next/server";
import { ACCOUNTANT_SESSION_COOKIE } from "@/lib/accountant/constants";
import {
  accountantSessionCookieOptions,
  accountantSessionTokenFromRequest,
  auditAccountantAction,
  getAccountantPortalContextFromRequest,
} from "@/lib/accountant/auth";
import { readAccountantSessionClaims } from "@/lib/accountant/jwt";
import { revokeAccountantSession } from "@/lib/accountant/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ctx = await getAccountantPortalContextFromRequest(req);
  if (ctx?.kind === "accountant") {
    await auditAccountantAction({
      ctx,
      action: "accountant.logout",
      req,
    }).catch(() => undefined);
  }

  let revoked = true;
  const claims = await readAccountantSessionClaims(accountantSessionTokenFromRequest(req));
  if (claims) {
    try {
      await revokeAccountantSession(claims.sid);
    } catch (error) {
      revoked = false;
      console.error("[accountant-logout] Session revocation failed.", error instanceof Error ? error.name : "error");
    }
  }

  const res = NextResponse.json(
    revoked ? { ok: true } : { ok: false, error: "Signed out on this device, but the server session could not be closed." },
    { status: revoked ? 200 : 503, headers: { "Cache-Control": "no-store, max-age=0" } }
  );
  res.cookies.set(ACCOUNTANT_SESSION_COOKIE, "", { ...accountantSessionCookieOptions(req), maxAge: 0 });
  return res;
}
