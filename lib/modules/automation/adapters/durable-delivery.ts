import type { Prisma, PrismaClient } from "@prisma/client";

export type DeliveryDb = Pick<PrismaClient, "studioIntegrationDelivery" | "studioWebhookReplay">;

/**
 * Atomically claim an outbound delivery idempotency key.
 * Returns { created: true } on first claim, { created: false, existing } on duplicate.
 */
export async function claimIntegrationDelivery(
  db: DeliveryDb,
  input: {
    channel: string;
    idempotencyKey: string;
    resultMeta?: Record<string, unknown>;
  }
): Promise<{ created: boolean; id: string }> {
  try {
    const row = await db.studioIntegrationDelivery.create({
      data: {
        channel: input.channel,
        idempotencyKey: input.idempotencyKey,
        status: "DELIVERED",
        resultMeta: (input.resultMeta ?? {}) as Prisma.InputJsonValue,
      },
    });
    return { created: true, id: row.id };
  } catch {
    const existing = await db.studioIntegrationDelivery.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) return { created: false, id: existing.id };
    throw new Error("integration_delivery_claim_failed");
  }
}

/**
 * Persist webhook event id for replay protection. Returns false if already seen.
 * Call AFTER signature verification succeeds.
 */
export async function recordWebhookEventOnce(
  db: DeliveryDb,
  input: { scope: string; eventId: string; meta?: Record<string, unknown> }
): Promise<{ accepted: boolean }> {
  try {
    await db.studioWebhookReplay.create({
      data: {
        scope: input.scope,
        eventId: input.eventId,
        meta: (input.meta ?? {}) as Prisma.InputJsonValue,
      },
    });
    return { accepted: true };
  } catch {
    const existing = await db.studioWebhookReplay.findUnique({
      where: {
        scope_eventId: { scope: input.scope, eventId: input.eventId },
      },
    });
    if (existing) return { accepted: false };
    throw new Error("webhook_replay_record_failed");
  }
}
