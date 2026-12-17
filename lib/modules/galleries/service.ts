import { createHash, randomBytes } from "node:crypto";
import type { GalleryType, Prisma, PrismaClient } from "@prisma/client";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireRead, requireWrite } from "@/lib/shared/authz/roles";
import {
  conflictError,
  notFoundError,
  validationError,
} from "@/lib/shared/errors/app-error";
import { recordGalleryActivity } from "./activity";
import { generateAccessCode, sanitizeClientText } from "./sanitize";
import { assertApprovalTransition } from "@/lib/shared/lifecycle/assert-transition";
import { Prisma as PrismaNS } from "@prisma/client";
import { publishBusinessEvent } from "@/lib/modules/automation/events/publish";

export type GalleryDb = Pick<
  PrismaClient,
  | "studioProject"
  | "studioMedia"
  | "studioGallery"
  | "studioGalleryMedia"
  | "studioApproval"
  | "studioNotification"
  | "domainOutbox"
  | "$transaction"
>;

const CLIENT_VIEWABLE = new Set([
  "SENT",
  "CLIENT_REVIEWING",
  "SELECTIONS_RECEIVED",
  "FINALIZED",
  "DELIVERED",
]);

export async function createGallery(
  db: GalleryDb,
  actor: AuthzActor,
  input: {
    projectId: string;
    title?: string;
    galleryType?: GalleryType;
    mediaIds?: string[];
    correlationId?: string;
  }
) {
  requireWrite(actor, { type: "project", id: input.projectId });
  const project = await db.studioProject.findUnique({
    where: { id: input.projectId },
    select: { id: true, title: true, clientId: true },
  });
  if (!project) throw notFoundError("Project not found");

  const gallery = await db.studioGallery.create({
    data: {
      projectId: project.id,
      clientId: project.clientId,
      title: input.title?.trim() || `${project.title} — Proof`,
      galleryType: input.galleryType ?? "PROOF",
      status: "DRAFT",
      revision: 1,
    },
  });

  if (input.mediaIds?.length) {
    await addGalleryAssets(db, actor, {
      galleryId: gallery.id,
      mediaIds: input.mediaIds,
      correlationId: input.correlationId,
    });
  }

  await recordGalleryActivity(db, {
    projectId: project.id,
    galleryId: gallery.id,
    eventType: "gallery.created",
    actor: actor.subjectId ?? actor.role,
    correlationId: input.correlationId,
  });

  return getGallery(db, actor, gallery.id);
}

export async function listProjectGalleries(
  db: GalleryDb,
  actor: AuthzActor,
  projectId: string
) {
  requireRead(actor, { type: "project", id: projectId });
  return db.studioGallery.findMany({
    where: { projectId },
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { media: true } },
    },
  });
}

export async function getGallery(db: GalleryDb, actor: AuthzActor, galleryId: string) {
  requireRead(actor, { type: "gallery", id: galleryId, galleryId });
  const gallery = await db.studioGallery.findUnique({
    where: { id: galleryId },
    include: {
      media: {
        orderBy: { sortOrder: "asc" },
        include: {
          media: {
            include: {
              derivatives: {
                where: { kind: { in: ["THUMB", "WEB_FULL"] } },
              },
            },
          },
        },
      },
      project: { select: { id: true, title: true, clientId: true, client: true } },
    },
  });
  if (!gallery) throw notFoundError("Gallery not found");
  return gallery;
}

export async function addGalleryAssets(
  db: GalleryDb,
  actor: AuthzActor,
  input: { galleryId: string; mediaIds: string[]; correlationId?: string }
) {
  requireWrite(actor, { type: "gallery", id: input.galleryId });
  const gallery = await db.studioGallery.findUnique({
    where: { id: input.galleryId },
    select: { id: true, projectId: true, status: true },
  });
  if (!gallery) throw notFoundError("Gallery not found");
  if (gallery.status === "ARCHIVED") {
    throw validationError("Cannot modify archived gallery");
  }

  const uniqueIds = Array.from(new Set(input.mediaIds.map((id) => id.trim()).filter(Boolean)));
  if (!uniqueIds.length) throw validationError("mediaIds required");

  const assets = await db.studioMedia.findMany({
    where: { id: { in: uniqueIds }, projectId: gallery.projectId },
    select: { id: true, processingStatus: true },
  });
  if (assets.length !== uniqueIds.length) {
    throw validationError("All media must belong to the gallery project");
  }
  const notReady = assets.filter((a) => a.processingStatus !== "READY");
  if (notReady.length) {
    throw validationError("Only READY assets can be added to a gallery");
  }

  const existing = await db.studioGalleryMedia.findMany({
    where: { galleryId: gallery.id },
    select: { mediaId: true, sortOrder: true },
  });
  const have = new Set(existing.map((e) => e.mediaId));
  let sort = existing.reduce((m, e) => Math.max(m, e.sortOrder), 0);
  for (const id of uniqueIds) {
    if (have.has(id)) continue;
    sort += 10;
    await db.studioGalleryMedia.create({
      data: { galleryId: gallery.id, mediaId: id, sortOrder: sort },
    });
  }
  return getGallery(db, actor, gallery.id);
}

export async function publishGallery(
  db: GalleryDb,
  actor: AuthzActor,
  input: { galleryId: string; correlationId?: string }
) {
  requireWrite(actor, { type: "gallery", id: input.galleryId });
  const gallery = await db.studioGallery.findUnique({
    where: { id: input.galleryId },
    include: {
      media: {
        include: { media: { select: { processingStatus: true } } },
      },
    },
  });
  if (!gallery) throw notFoundError("Gallery not found");
  if (!gallery.media.length) {
    throw validationError("Publish requires at least one READY asset");
  }
  if (gallery.media.some((m) => m.media.processingStatus !== "READY")) {
    throw validationError("All gallery assets must be READY");
  }

  let accessCode = gallery.accessCode;
  if (!accessCode) {
    for (let i = 0; i < 8; i++) {
      const candidate = generateAccessCode();
      const clash = await db.studioGallery.findUnique({
        where: { accessCode: candidate },
        select: { id: true },
      });
      if (!clash) {
        accessCode = candidate;
        break;
      }
    }
    if (!accessCode) throw validationError("Failed to allocate access code");
  }

  const nextRevision =
    gallery.status === "DRAFT" || gallery.status === "READY_TO_SEND"
      ? gallery.revision
      : gallery.revision + 1;

  const updated = await db.studioGallery.update({
    where: { id: gallery.id },
    data: {
      status: "SENT",
      accessCode,
      sentAt: new Date(),
      publishedAt: new Date(),
      revision: nextRevision,
      selectionsSubmittedAt: null,
      clientFeedback: null,
    },
  });

  await recordGalleryActivity(db, {
    projectId: gallery.projectId,
    galleryId: gallery.id,
    eventType: "gallery.published",
    actor: actor.subjectId ?? actor.role,
    correlationId: input.correlationId,
    meta: { revision: updated.revision, accessCode },
  });

  return updated;
}

export async function archiveGallery(
  db: GalleryDb,
  actor: AuthzActor,
  galleryId: string
) {
  requireWrite(actor, { type: "gallery", id: galleryId });
  const gallery = await db.studioGallery.findUnique({ where: { id: galleryId } });
  if (!gallery) throw notFoundError("Gallery not found");
  const updated = await db.studioGallery.update({
    where: { id: galleryId },
    data: { status: "ARCHIVED" },
  });
  await recordGalleryActivity(db, {
    projectId: gallery.projectId,
    galleryId,
    eventType: "gallery.archived",
    actor: actor.subjectId ?? actor.role,
  });
  return updated;
}

export function isStudioGalleryClientViewable(status: string) {
  return CLIENT_VIEWABLE.has(status);
}

export async function updateSelections(
  db: GalleryDb,
  input: {
    galleryId: string;
    selections: Array<{ mediaId: string; selected: boolean; feedback?: string }>;
    submit?: boolean;
    galleryFeedback?: string;
    actorId: string;
    correlationId?: string;
  }
) {
  const gallery = await db.studioGallery.findUnique({
    where: { id: input.galleryId },
    include: { media: true },
  });
  if (!gallery) throw notFoundError("Gallery not found");
  if (!isStudioGalleryClientViewable(gallery.status)) {
    throw validationError("Gallery is not open for selections");
  }

  const allowed = new Set(gallery.media.map((m) => m.mediaId));
  for (const sel of input.selections) {
    if (!allowed.has(sel.mediaId)) {
      throw validationError("Selection references media outside this gallery");
    }
    const feedback = sanitizeClientText(sel.feedback, 1000);
    await db.studioGalleryMedia.update({
      where: {
        galleryId_mediaId: { galleryId: gallery.id, mediaId: sel.mediaId },
      },
      data: {
        selectionState: sel.selected ? "selected" : "none",
        feedback,
      },
    });
  }

  if (!input.submit) {
    return getGallery(db, { role: "client", galleryId: gallery.id } as AuthzActor, gallery.id);
  }

  const clientFeedback = sanitizeClientText(input.galleryFeedback, 4000);
  const updated = await db.studioGallery.update({
    where: { id: gallery.id },
    data: {
      status: "SELECTIONS_RECEIVED",
      selectionsSubmittedAt: new Date(),
      clientFeedback,
    },
  });

  await recordGalleryActivity(db, {
    projectId: gallery.projectId,
    galleryId: gallery.id,
    eventType: "gallery.selection_submitted",
    actor: input.actorId,
    correlationId: input.correlationId,
    meta: { revision: gallery.revision },
  });

  const selectedIds = (
    await db.studioGalleryMedia.findMany({
      where: { galleryId: gallery.id, selectionState: "selected" },
      select: { mediaId: true },
    })
  ).map((r) => r.mediaId);

  await createPendingApproval(db, {
    projectId: gallery.projectId,
    galleryId: gallery.id,
    galleryRevision: gallery.revision,
    selectedMediaIds: selectedIds,
    actorId: input.actorId,
    correlationId: input.correlationId,
  });

  return updated;
}

async function createPendingApproval(
  db: GalleryDb,
  input: {
    projectId: string;
    galleryId: string;
    galleryRevision: number;
    selectedMediaIds: string[];
    actorId: string;
    correlationId?: string;
  }
) {
  const idempotencyKey = `gallery-selection:${input.galleryId}:r${input.galleryRevision}`;
  try {
    await db.studioApproval.create({
      data: {
        kind: "GALLERY_SELECTION",
        status: "PENDING",
        projectId: input.projectId,
        galleryId: input.galleryId,
        galleryRevision: input.galleryRevision,
        actorType: "client",
        actorId: input.actorId,
        idempotencyKey,
        payload: {
          selectedMediaIds: input.selectedMediaIds,
          correlationId: input.correlationId ?? null,
        } as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    if (
      err instanceof PrismaNS.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return;
    }
    throw err;
  }
}

export async function decideGalleryApproval(
  db: GalleryDb,
  actor: AuthzActor,
  input: {
    galleryId: string;
    decision: "APPROVED" | "CHANGES_REQUESTED" | "REJECTED";
    expectedRevision: number;
    note?: string;
    correlationId?: string;
    idempotencyKey?: string;
  }
) {
  requireWrite(actor, { type: "gallery", id: input.galleryId });
  const gallery = await db.studioGallery.findUnique({
    where: { id: input.galleryId },
  });
  if (!gallery) throw notFoundError("Gallery not found");
  if (gallery.revision !== input.expectedRevision) {
    throw conflictError("Stale gallery revision", input.correlationId);
  }

  const pending = await db.studioApproval.findFirst({
    where: {
      galleryId: gallery.id,
      galleryRevision: gallery.revision,
      kind: "GALLERY_SELECTION",
      status: "PENDING",
    },
    orderBy: { createdAt: "desc" },
  });
  if (!pending) throw notFoundError("No pending approval for this revision");

  assertApprovalTransition(pending.status, input.decision, input.correlationId);

  const idem =
    input.idempotencyKey?.trim() ||
    `decide:${pending.id}:${input.decision}:${createHash("sha256")
      .update(String(input.correlationId ?? ""))
      .digest("hex")
      .slice(0, 12)}`;

  let decided;
  try {
    decided = await db.studioApproval.update({
      where: { id: pending.id },
      data: {
        status: input.decision,
        decidedAt: new Date(),
        actorType: actor.role,
        actorId: actor.subjectId ?? actor.role,
        idempotencyKey: pending.idempotencyKey ?? idem,
        payload: {
          ...(typeof pending.payload === "object" && pending.payload
            ? (pending.payload as object)
            : {}),
          decisionNote: sanitizeClientText(input.note, 1000),
        } as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    if (
      err instanceof PrismaNS.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const existing = await db.studioApproval.findUnique({
        where: { idempotencyKey: idem },
      });
      if (existing) return existing;
    }
    throw err;
  }

  if (input.decision === "APPROVED") {
    await db.studioGallery.update({
      where: { id: gallery.id },
      data: { status: "FINALIZED" },
    });
    await recordGalleryActivity(db, {
      projectId: gallery.projectId,
      galleryId: gallery.id,
      eventType: "gallery.approved",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
      meta: { revision: gallery.revision },
    });
    await publishBusinessEvent(db, {
      eventType: "gallery.approved",
      entityType: "StudioGallery",
      entityId: gallery.id,
      idempotencyKey: `gallery.approved:${gallery.id}:r${gallery.revision}`,
      producingModule: "galleries.approval",
      correlationId: input.correlationId,
      payload: {
        projectId: gallery.projectId,
        revision: gallery.revision,
      },
    });
  } else if (input.decision === "CHANGES_REQUESTED") {
    await db.studioGallery.update({
      where: { id: gallery.id },
      data: { status: "CLIENT_REVIEWING" },
    });
    await recordGalleryActivity(db, {
      projectId: gallery.projectId,
      galleryId: gallery.id,
      eventType: "gallery.changes_requested",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
      meta: { revision: gallery.revision },
    });
  }

  return decided;
}

export function newDeliveryAccessToken() {
  return randomBytes(24).toString("base64url");
}
