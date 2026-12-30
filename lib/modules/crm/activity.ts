import type { Prisma, PrismaClient } from "@prisma/client";
import { createLogger } from "@/lib/shared/logging/logger";

export type LeadActivityEventType =
  | "lead.created"
  | "lead.updated"
  | "lead.status_changed"
  | "lead.qualified"
  | "lead.converted"
  | "lead.note_added"
  | "lead.follow_up_scheduled";

type Db = Pick<PrismaClient, "studioNotification">;

/**
 * Persist CRM activity via StudioNotification.payload (no new migration).
 * kind = lead.activity; payload.leadId scopes the timeline.
 */
export async function recordLeadActivity(
  db: Db,
  input: {
    leadId: string;
    eventType: LeadActivityEventType;
    actor: string;
    meta?: Record<string, unknown>;
    correlationId?: string;
  }
) {
  const log = createLogger({
    module: "crm.activity",
    correlationId: input.correlationId,
  });

  await db.studioNotification.create({
    data: {
      kind: "lead.activity",
      title: input.eventType,
      body: `${input.eventType} by ${input.actor}`,
      payload: {
        leadId: input.leadId,
        eventType: input.eventType,
        actor: input.actor,
        correlationId: input.correlationId ?? null,
        meta: input.meta ?? {},
        at: new Date().toISOString(),
      } as Prisma.InputJsonValue,
    },
  });

  log.info(input.eventType, { leadId: input.leadId, actor: input.actor });
}

export async function listLeadActivities(db: Db, leadId: string, take = 50) {
  // Filter in memory for JSON payload reliability across Prisma/Postgres versions.
  const rows = await db.studioNotification.findMany({
    where: { kind: "lead.activity" },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return rows
    .filter((r) => {
      const payload = (r.payload ?? {}) as Record<string, unknown>;
      return payload.leadId === leadId;
    })
    .slice(0, take)
    .map((r) => {
      const payload = (r.payload ?? {}) as Record<string, unknown>;
      return {
        id: r.id,
        eventType: String(payload.eventType ?? r.title),
        actor: String(payload.actor ?? "system"),
        createdAt: r.createdAt,
        meta: (payload.meta as Record<string, unknown>) ?? {},
        correlationId:
          typeof payload.correlationId === "string" ? payload.correlationId : null,
      };
    });
}
