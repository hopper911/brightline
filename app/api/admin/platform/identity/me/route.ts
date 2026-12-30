import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { defaultAuthorizationService } from "@/lib/platform/authorization/default-authorization-service";
import { isAuthorizationError } from "@/lib/platform/authorization/errors";
import { createPlatformContextForTenant } from "@/lib/platform/context/types";
import { isPlatformFeatureEnabled } from "@/lib/platform/features";
import { defaultIdentityService } from "@/lib/platform/identity/default-identity-service";
import { resolvePlatformUserFromLegacySession } from "@/lib/platform/identity/legacy-resolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin identity probe — legacy admin cookie + optional platform RBAC dual-auth (Phase 8B).
 * Does NOT replace authorizeAdminRequest.
 */
export async function GET(req: Request) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const identityEnabled = isPlatformFeatureEnabled("identity");
  if (!identityEnabled) {
    return NextResponse.json({
      ok: true,
      identityEnabled: false,
      rbacEnabled: false,
      user: null,
      memberships: [],
      permissions: [],
    });
  }

  const context = createPlatformContextForTenant("brightline");
  const user = await resolvePlatformUserFromLegacySession(context, { kind: "admin_access" });
  const memberships = user
    ? await defaultIdentityService.getMemberships(context, user.id)
    : [];

  const subject = user
    ? ({ kind: "user" as const, userId: user.id })
    : ({ kind: "legacy_admin" as const });

  try {
    await defaultAuthorizationService.requirePermission({
      subject,
      tenant: "brightline",
      permission: "platform.identity.read",
    });
  } catch (error) {
    if (isAuthorizationError(error) && error.code === "FORBIDDEN") {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    throw error;
  }

  const permissions = await defaultAuthorizationService.listPermissions({
    subject,
    tenant: "brightline",
  });

  return NextResponse.json({
    ok: true,
    identityEnabled: true,
    rbacEnabled: true,
    rbacProbe: true,
    user,
    memberships,
    permissions,
  });
}
