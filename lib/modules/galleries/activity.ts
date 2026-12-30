import type { Prisma, PrismaClient } from "@prisma/client";
import { createLogger } from "@/lib/shared/logging/logger";

export type GalleryActivityEventType =
  | "gallery.created"
  | "gallery.published"
  | "gallery.selection_submitted"
  | "gallery.changes_requested"
  | "gallery.approved"
  | "gallery.archived";

type Db = Pick<PrismaClient, "studioNotification">;

export async function recordGalleryActivity(
  db: Db,
  input: {
    projectId: string;
    galleryId: string;
    eventType: GalleryActivityEventType;
    actor: string;
    meta?: Record<string, unknown>;
    correlationId?: string;
  }
) {
  const log = createLogger({
    module: "galleries.activity",
    correlationId: input.correlationId,
  });
  await db.studioNotification.create({
    data: {
      kind: "gallery.activity",
      title: input.eventType,
      body: `${input.eventType} by ${input.actor}`,
      studioProjectId: input.projectId,
      payload: {
        schemaVersion: 1,
        projectId: input.projectId,
        galleryId: input.galleryId,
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
    galleryId: input.galleryId,
    actor: input.actor,
  });
}
