import type { Prisma, PrismaClient } from "@prisma/client";
import {
  buildBusinessEvent,
  type BusinessEventType,
  type BusinessEventEnvelope,
} from "./contracts";

export type OutboxDb = Pick<PrismaClient, "domainOutbox">;

/**
 * Persist a business event to DomainOutbox. Prefer calling inside the same
 * transaction as the originating business write.
 */
export async function publishBusinessEvent(
  db: OutboxDb | { domainOutbox: OutboxDb["domainOutbox"] },
  input: {
    eventType: BusinessEventType;
    entityType: string;
    entityId: string;
    idempotencyKey: string;
    producingModule: string;
    correlationId?: string;
    causationId?: string | null;
    payload?: Record<string, unknown>;
  }
): Promise<{ created: boolean; eventId: string; envelope: BusinessEventEnvelope }> {
  const envelope = buildBusinessEvent(input);

  try {
    const row = await db.domainOutbox.create({
      data: {
        eventType: envelope.eventType,
        schemaVersion: envelope.schemaVersion,
        aggregateType: envelope.entityType,
        aggregateId: envelope.entityId,
        correlationId: envelope.correlationId,
        causationId: envelope.causationId ?? null,
        idempotencyKey: envelope.idempotencyKey,
        payload: envelope as unknown as Prisma.InputJsonValue,
        status: "PENDING",
        nextAttemptAt: new Date(),
      },
    });
    return { created: true, eventId: row.id, envelope };
  } catch (err) {
    // Unique idempotency — return existing when the unique constraint raced
    if (typeof db.domainOutbox?.findUnique === "function") {
      const existing = await db.domainOutbox.findUnique({
        where: { idempotencyKey: envelope.idempotencyKey },
      });
      if (existing) {
        return {
          created: false,
          eventId: existing.id,
          envelope: existing.payload as unknown as BusinessEventEnvelope,
        };
      }
    }
    throw err;
  }
}
