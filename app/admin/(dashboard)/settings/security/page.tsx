import { redirect } from "next/navigation";
import { hasAdminAccess } from "@/lib/admin-auth";
import { getAdminMfaStatus, getPendingAdminMfaSecret } from "@/lib/admin-mfa";
import { prisma } from "@/lib/prisma";
import SecurityClient from "./security-client";

export const metadata = {
  title: "Security · Admin · BRIGHTLINE Photography",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  if (!(await hasAdminAccess())) redirect("/admin/login");

  const [status, pendingSecret, activeSessions] = await Promise.all([
    getAdminMfaStatus(),
    getPendingAdminMfaSecret(),
    prisma.adminSession.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  const issuer = encodeURIComponent("BRIGHTLINE Photography Admin");

  return (
    <SecurityClient
      status={status}
      activeSessions={activeSessions}
      pending={
        pendingSecret
          ? { secret: pendingSecret, uri: `otpauth://totp/${issuer}:owner?secret=${pendingSecret}&issuer=${issuer}&digits=6&period=30` }
          : null
      }
    />
  );
}
