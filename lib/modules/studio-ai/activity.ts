import type { Prisma, PrismaClient } from "@prisma/client";
import { createLogger } from "@/lib/shared/logging/logger";

export type AiActivityEvent =
  | "ai.analysis_requested"
  | "ai.analysis_completed"
  | "ai.analysis_failed"
  | "ai.recommendation_accepted"
  | "ai.recommendation_edited"
  | "ai.recommendation_rejected"
  | "ai.project_brief_generated";

export async function recordAiActivity(
  db: Pick<PrismaClient, "studioNotification">,
  input: {
    leadId: string;
    executionId?: string;
    eventType: AiActivityEvent;
    actor: string;
    correlationId?: string;
    meta?: Record<string, unknown>;
  }
) {
  const log = createLogger({
    module: "studio-ai.activity",
    correlationId: input.correlationId,
  });
  await db.studioNotification.create({
    data: {
      kind: "ai.activity",
      title: input.eventType,
      body: `${input.eventType} by ${input.actor}`,
      payload: {
        schemaVersion: 1,
        leadId: input.leadId,
        executionId: input.executionId ?? null,
        eventType: input.eventType,
        actor: input.actor,
        correlationId: input.correlationId ?? null,
        meta: input.meta ?? {},
        at: new Date().toISOString(),
      } as Prisma.InputJsonValue,
    },
  });
  log.info(input.eventType, { leadId: input.leadId, executionId: input.executionId });
}
