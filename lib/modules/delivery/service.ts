import type { Prisma, PrismaClient } from "@prisma/client";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireRead, requireWrite } from "@/lib/shared/authz/roles";
import {
  notFoundError,
  validationError,
} from "@/lib/shared/errors/app-error";
import { createLogger } from "@/lib/shared/logging/logger";
import { newDeliveryAccessToken } from "@/lib/modules/galleries/service";

export type DeliveryDb = Pick<
  PrismaClient,
  | "studioProject"
  | "studioGallery"
  | "studioGalleryMedia"
  | "studioApproval"
  | "studioDeliveryPackage"
  | "studioDeliveryPackageItem"
  | "studioMedia"
  | "studioNotification"
  | "$transaction"
>;

async function recordDeliveryActivity(
  db: DeliveryDb,
  input: {
    projectId: string;
    packageId: string;
    eventType: "delivery.created" | "delivery.published" | "delivery.downloaded";
    actor: string;
    meta?: Record<string, unknown>;
    correlationId?: string;
  }
) {
  const log = createLogger({
    module: "delivery.activity",
    correlationId: input.correlationId,
  });
  await db.studioNotification.create({
    data: {
      kind: "delivery.activity",
      title: input.eventType,
      body: `${input.eventType} by ${input.actor}`,
      studioProjectId: input.projectId,
      payload: {
        schemaVersion: 1,
        projectId: input.projectId,
        packageId: input.packageId,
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
    packageId: input.packageId,
  });
}

/**
 * Build a draft delivery package from an APPROVED gallery revision's selected media.
 * Falls back to all gallery media if none selected.
 */
export async function createDeliveryFromApprovedGallery(
  db: DeliveryDb,
  actor: AuthzActor,
  input: {
    galleryId: string;
    expectedRevision: number;
    correlationId?: string;
  }
) {
  requireWrite(actor, { type: "project" });
  const gallery = await db.studioGallery.findUnique({
    where: { id: input.galleryId },
    include: {
      media: true,
      project: { select: { id: true, title: true, clientId: true } },
    },
  });
  if (!gallery) throw notFoundError("Gallery not found");
  if (gallery.revision !== input.expectedRevision) {
    throw validationError("Gallery revision mismatch");
  }

  const approval = await db.studioApproval.findFirst({
    where: {
      galleryId: gallery.id,
      galleryRevision: gallery.revision,
      kind: "GALLERY_SELECTION",
      status: "APPROVED",
    },
  });
  if (!approval) {
    throw validationError("Gallery revision must be APPROVED before delivery");
  }

  const selected = gallery.media.filter((m) => m.selectionState === "selected");
  const mediaIds = (selected.length ? selected : gallery.media).map((m) => m.mediaId);
  if (!mediaIds.length) throw validationError("No media available for delivery");

  const ready = await db.studioMedia.findMany({
    where: {
      id: { in: mediaIds },
      projectId: gallery.projectId,
      processingStatus: "READY",
    },
    select: { id: true },
  });
  if (ready.length !== mediaIds.length) {
    throw validationError("Delivery may only include READY StudioMedia");
  }

  const pkg = await db.$transaction(async (tx) => {
    const created = await tx.studioDeliveryPackage.create({
      data: {
        studioProjectId: gallery.projectId,
        studioClientId: gallery.clientId ?? gallery.project.clientId,
        galleryId: gallery.id,
        galleryRevision: gallery.revision,
        title: `${gallery.project.title} — Delivery`,
        status: "READY",
        accessToken: newDeliveryAccessToken(),
      },
    });
    let sort = 0;
    for (const id of mediaIds) {
      sort += 10;
      await tx.studioDeliveryPackageItem.create({
        data: {
          studioDeliveryPackageId: created.id,
          studioMediaId: id,
          sortOrder: sort,
        },
      });
    }
    return created;
  });

  await recordDeliveryActivity(db, {
    projectId: gallery.projectId,
    packageId: pkg.id,
    eventType: "delivery.created",
    actor: actor.subjectId ?? actor.role,
    correlationId: input.correlationId,
    meta: { itemCount: mediaIds.length },
  });

  return getDeliveryPackage(db, actor, pkg.id);
}

export async function publishDeliveryPackage(
  db: DeliveryDb,
  actor: AuthzActor,
  packageId: string,
  correlationId?: string
) {
  requireWrite(actor, { type: "package", id: packageId });
  const pkg = await db.studioDeliveryPackage.findUnique({
    where: { id: packageId },
    include: { items: true },
  });
  if (!pkg) throw notFoundError("Delivery package not found");
  if (!pkg.items.length) throw validationError("Cannot publish empty package");
  if (pkg.status === "PUBLISHED") return pkg;

  const updated = await db.studioDeliveryPackage.update({
    where: { id: packageId },
    data: { status: "PUBLISHED", publishedAt: new Date() },
  });

  await recordDeliveryActivity(db, {
    projectId: pkg.studioProjectId,
    packageId: pkg.id,
    eventType: "delivery.published",
    actor: actor.subjectId ?? actor.role,
    correlationId,
  });

  return updated;
}

export async function getDeliveryPackage(
  db: DeliveryDb,
  actor: AuthzActor,
  packageId: string
) {
  requireRead(actor, { type: "package", id: packageId });
  const pkg = await db.studioDeliveryPackage.findUnique({
    where: { id: packageId },
    include: {
      items: {
        orderBy: { sortOrder: "asc" },
        include: {
          media: {
            include: {
              derivatives: { where: { kind: { in: ["THUMB", "WEB_FULL"] } } },
            },
          },
        },
      },
    },
  });
  if (!pkg) throw notFoundError("Delivery package not found");
  return pkg;
}

export async function getDeliveryByAccessToken(db: DeliveryDb, token: string) {
  const pkg = await db.studioDeliveryPackage.findUnique({
    where: { accessToken: token },
    include: {
      items: {
        orderBy: { sortOrder: "asc" },
        include: {
          media: {
            include: {
              derivatives: { where: { kind: { in: ["THUMB", "WEB_FULL"] } } },
            },
          },
        },
      },
      project: { select: { id: true, title: true, client: true } },
    },
  });
  if (!pkg) throw notFoundError("Delivery package not found");
  if (pkg.status !== "PUBLISHED") {
    throw validationError("Delivery package is not published");
  }
  return pkg;
}

export async function listProjectDeliveries(
  db: DeliveryDb,
  actor: AuthzActor,
  projectId: string
) {
  requireRead(actor, { type: "project", id: projectId });
  return db.studioDeliveryPackage.findMany({
    where: { studioProjectId: projectId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { items: true } } },
  });
}

export async function recordDownloadActivity(
  db: DeliveryDb,
  input: {
    projectId: string;
    packageId: string;
    mediaId: string;
    actor: string;
  }
) {
  await recordDeliveryActivity(db, {
    projectId: input.projectId,
    packageId: input.packageId,
    eventType: "delivery.downloaded",
    actor: input.actor,
    meta: { mediaId: input.mediaId },
  });
}
