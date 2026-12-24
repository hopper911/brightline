import { prisma } from "@/lib/prisma";
import { matchingTotpStep } from "./totp";

export const TOTP_ACCEPTED_ACTION = "accountant.totp.accepted";

/**
 * Accept an authenticator code once. The accepted time step is recorded in the
 * accountant audit log, and a row lock serializes concurrent attempts so the
 * same code cannot be accepted twice.
 */
export async function consumeTotpCode(accessId: string, secret: string, code: string, timeMs = Date.now()): Promise<boolean> {
  const step = matchingTotpStep(secret, code, timeMs);
  if (step === null) return false;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "AccountantAccess" WHERE id = ${accessId} FOR UPDATE`;
    const previous = await tx.accountantAuditLog.findMany({
      where: {
        actorAccountantId: accessId,
        action: TOTP_ACCEPTED_ACTION,
        createdAt: { gte: new Date(timeMs - 5 * 60_000) },
      },
      select: { metadata: true },
    });
    const reused = previous.some((entry) => {
      const metadata = entry.metadata;
      return Boolean(metadata && typeof metadata === "object" && !Array.isArray(metadata) && metadata.step === step);
    });
    if (reused) return false;
    await tx.accountantAuditLog.create({
      data: {
        actorType: "accountant",
        actorAccountantId: accessId,
        action: TOTP_ACCEPTED_ACTION,
        entityType: "AccountantAccess",
        entityId: accessId,
        metadata: { step },
      },
    });
    return true;
  });
}
