import type { Prisma, PrismaClient } from "@prisma/client";
import { createLogger } from "@/lib/shared/logging/logger";

export type AssetActivityEventType =
  | "asset.ingestion_started"
  | "asset.uploaded"
  | "asset.processing_started"
  | "asset.processing_completed"
  | "asset.processing_failed"
  | "asset.ready";

type Db = Pick<PrismaClient, "studioNotification">;

/** Persist asset activity via StudioNotification (ADR-011 style). */
export async function recordAssetActivity(
  db: Db,
  input: {
    projectId: string;
    assetId: string;
    eventType: AssetActivityEventType;
    actor: string;
    meta?: Record<string, unknown>;
    correlationId?: string;
  }
) {
  const log = createLogger({
    module: "assets.activity",
    correlationId: input.correlationId,
  });

  await db.studioNotification.create({
    data: {
      kind: "asset.activity",
      title: input.eventType,
      body: `${input.eventType} by ${input.actor}`,
      studioProjectId: input.projectId,
      payload: {
        schemaVersion: 1,
        projectId: input.projectId,
        assetId: input.assetId,
        eventType: input.eventType,
        actor: input.actor,
        correlationId: input.correlationId ?? null,
        meta: input.meta ?? {},
        at: new Date().toISOString(),
      } as Prisma.InputJsonValue,
    },
  });

  log.info(input.eventType, {
    projectId: input.projectId,
    assetId: input.assetId,
    actor: input.actor,
  });
}
