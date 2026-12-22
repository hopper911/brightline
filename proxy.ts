import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ACCOUNTANT_SESSION_COOKIE, verifyAccountantSessionToken } from "@/lib/accountant-cookie";
import { adminCookieIndicatesAccess } from "@/lib/admin-cookie";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { buildContentSecurityPolicy, createCspNonce } from "@/lib/csp";
import { pathRequiresCsrf } from "@/lib/truth/security";

function withCsp(
  request: NextRequest,
  response: NextResponse,
  nonce: string,
  csp: string
): NextResponse {
  response.headers.set("Content-Security-Policy", csp);
  // Also mirror on request for Next.js nonce extraction during render.
  void request;
  void nonce;
  return response;
}

function isClientApiPath(pathname: string): boolean {
  return pathname === "/api/client" || pathname.startsWith("/api/client/");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = createCspNonce();
  const csp = buildContentSecurityPolicy(nonce, "brightline");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Next.js reads CSP from the *request* to stamp framework scripts with the nonce.
  requestHeaders.set("Content-Security-Policy", csp);

  // Permanent CSRF baseline (lib/truth/security) plus client-gallery mutations.
  if (pathRequiresCsrf(pathname) || isClientApiPath(pathname)) {
    const csrf = rejectCrossSiteMutation(request, {
      requestOrigin: request.nextUrl.origin,
    });
    if (csrf) {
      csrf.headers.set("Content-Security-Policy", csp);
      return csrf;
    }
  }

  // Accountant + AI APIs: CSRF above; auth is enforced per-route.
  if (pathname.startsWith("/api/accountant") || pathname.startsWith("/api/ai")) {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    return withCsp(request, res, nonce, csp);
  }

  // Accountant pages: require admin session or accountant JWT (not just layout redirect).
  if (pathname.startsWith("/accountant")) {
    if (pathname.startsWith("/accountant/login") || pathname.startsWith("/accountant/invite/")) {
      const res = NextResponse.next({ request: { headers: requestHeaders } });
      return withCsp(request, res, nonce, csp);
    }
    const adminAccess = adminCookieIndicatesAccess(
      request.cookies.get("admin_access")?.value
    );
    const accountantId = await verifyAccountantSessionToken(
      request.cookies.get(ACCOUNTANT_SESSION_COOKIE)?.value
    );
    if (adminAccess || accountantId) {
      const res = NextResponse.next({ request: { headers: requestHeaders } });
      return withCsp(request, res, nonce, csp);
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/accountant/login";
    loginUrl.search = "";
    const res = NextResponse.redirect(loginUrl);
    return withCsp(request, res, nonce, csp);
  }

  // Exact segment boundaries — do NOT treat `/api/studio-os/*` as `/api/studio*`.
  const isStudioOperatorApi =
    pathname === "/api/studio" || pathname.startsWith("/api/studio/");
  const isStudioOperatorPage =
    pathname === "/studio" || pathname.startsWith("/studio/");
  const isOperatorPath =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/admin") ||
    isStudioOperatorPage ||
    isStudioOperatorApi;

  if (!isOperatorPath) {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    return withCsp(request, res, nonce, csp);
  }

  if (pathname.startsWith("/admin/login") || pathname.startsWith("/api/admin/login")) {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    return withCsp(request, res, nonce, csp);
  }

  const adminAccess = adminCookieIndicatesAccess(
    request.cookies.get("admin_access")?.value
  );
  const correlationId =
    request.headers.get("x-brightline-correlation-id")?.trim() ||
    (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 32)
      : `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`);
  requestHeaders.set("x-brightline-correlation-id", correlationId);

  if (adminAccess) {
    requestHeaders.set("x-brightline-admin-pathname", pathname);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("x-brightline-correlation-id", correlationId);
    return withCsp(request, res, nonce, csp);
  }

  if (pathname.startsWith("/api/admin") || isStudioOperatorApi) {
    const res = NextResponse.json(
      {
        ok: false,
        error: "Admin session expired. Please log in again at /admin/login.",
        code: "admin_session",
      },
      { status: 401 }
    );
    res.headers.set("x-brightline-correlation-id", correlationId);
    return withCsp(request, res, nonce, csp);
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/admin/login";
  loginUrl.searchParams.set("next", pathname);
  const res = NextResponse.redirect(loginUrl);
  res.headers.set("x-brightline-correlation-id", correlationId);
  return withCsp(request, res, nonce, csp);
}

export const config = {
  matcher: [
    /*
     * Apply CSP nonce to page + API routes; skip Next internals and static assets.
     */
    {
      source: "/((?!_next/static|_next/image|favicon.ico|favicon.png|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
    },
  ],
};
