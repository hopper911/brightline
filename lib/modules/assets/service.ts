import { promises as fs } from "node:fs";
import path from "node:path";
import type {
  Prisma,
  PrismaClient,
  StudioMedia,
  StudioMediaProcessingStatus,
} from "@prisma/client";
import { Prisma as PrismaNS } from "@prisma/client";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireWrite, requireRead } from "@/lib/shared/authz/roles";
import {
  conflictError,
  notFoundError,
  validationError,
} from "@/lib/shared/errors/app-error";
import { createLogger } from "@/lib/shared/logging/logger";
import { discoverImageFiles } from "./discover";
import { processSourceImage } from "./process";
import { studioOsAssetKey } from "./keys";
import { assetObjectExists, putAssetObject, publicAssetUrl } from "./storage";
import { recordAssetActivity } from "./activity";
import { assertMediaStatusTransition, canRetryFailed } from "./lifecycle";
import {
  assertAllowedImageMime,
  assertFileStable,
  assertNotSymlinkOutsideRoot,
  assertSafeSourcePath,
  assertSourceSize,
  detectMimeFromMagic,
  extensionAllowed,
} from "./validate";

export type AssetDb = Pick<
  PrismaClient,
  "studioProject" | "studioMedia" | "studioMediaDerivative" | "studioNotification" | "$transaction"
>;

function filenameBase(name: string) {
  return path.basename(name).replace(/\.[^.]+$/, "") || "asset";
}

export async function listProjectAssets(
  db: AssetDb,
  actor: AuthzActor,
  input: {
    projectId: string;
    status?: StudioMediaProcessingStatus;
    q?: string;
    take?: number;
  }
) {
  requireRead(actor, { type: "project", id: input.projectId });
  const project = await db.studioProject.findUnique({
    where: { id: input.projectId },
    select: { id: true },
  });
  if (!project) throw notFoundError("Project not found");

  const where: Prisma.StudioMediaWhereInput = { projectId: input.projectId };
  if (input.status) where.processingStatus = input.status;
  if (input.q?.trim()) {
    where.filename = { contains: input.q.trim(), mode: "insensitive" };
  }

  const [rows, counts] = await Promise.all([
    db.studioMedia.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(input.take ?? 100, 200),
      include: {
        derivatives: {
          select: { id: true, kind: true, r2Key: true, width: true, height: true, bytes: true },
        },
      },
    }),
    db.studioMedia.groupBy({
      by: ["processingStatus"],
      where: { projectId: input.projectId },
      _count: { _all: true },
    }),
  ]);

  return {
    assets: rows,
    counts: Object.fromEntries(
      counts.map((c) => [c.processingStatus, c._count._all])
    ) as Record<string, number>,
    total: counts.reduce((n, c) => n + c._count._all, 0),
  };
}

export type IngestPlanItem = {
  relativePath: string;
  absolutePath: string;
  size: number;
  action: "ingest" | "skip_unsupported";
};

export async function planIngestDirectory(input: {
  sourceDir: string;
  recursive?: boolean;
}): Promise<{ files: IngestPlanItem[]; backend: string }> {
  const files = await discoverImageFiles(input.sourceDir, {
    recursive: input.recursive,
  });
  return {
    backend: process.env.STUDIO_OS_ALLOW_R2_INGEST === "1" ? "r2" : "local",
    files: files.map((f) => ({
      relativePath: f.relativePath,
      absolutePath: f.absolutePath,
      size: f.size,
      action: extensionAllowed(f.absolutePath) ? "ingest" : "skip_unsupported",
    })),
  };
}

export type IngestFileResult =
  | {
      ok: true;
      created: boolean;
      duplicate: boolean;
      assetId: string;
      status: StudioMediaProcessingStatus;
      durationMs: number;
      filename: string;
    }
  | {
      ok: false;
      filename: string;
      error: string;
      assetId?: string;
    };

/**
 * Ingest one local image into StudioMedia + derivatives.
 * Storage default: local filesystem (no production R2 writes).
 */
export async function ingestLocalImage(
  db: AssetDb,
  actor: AuthzActor,
  input: {
    projectId: string;
    filePath: string;
    sourceRoot: string;
    uploadBatchId?: string;
    correlationId?: string;
    skipStableCheck?: boolean;
  }
): Promise<IngestFileResult> {
  requireWrite(actor, { type: "project", id: input.projectId });
  const log = createLogger({
    module: "assets.ingest",
    correlationId: input.correlationId,
  });

  const project = await db.studioProject.findUnique({
    where: { id: input.projectId },
    select: { id: true, title: true },
  });
  if (!project) throw notFoundError("Project not found");

  const safePath = assertSafeSourcePath(input.sourceRoot, input.filePath);
  await assertNotSymlinkOutsideRoot(input.sourceRoot, safePath);
  if (!input.skipStableCheck) await assertFileStable(safePath);

  const filename = path.basename(safePath);
  try {
    const buf = await fs.readFile(safePath);
    assertSourceSize(buf.byteLength);
    const magicMime = detectMimeFromMagic(buf);
    const mime = assertAllowedImageMime(magicMime ?? guessMime(filename));

    const processed = await processSourceImage(buf);

    const existing = await db.studioMedia.findFirst({
      where: {
        projectId: input.projectId,
        contentSha256: processed.contentSha256,
      },
      select: { id: true, processingStatus: true },
    });
    if (existing) {
      log.info("ingest.duplicate", {
        projectId: input.projectId,
        assetId: existing.id,
      });
      return {
        ok: true,
        created: false,
        duplicate: true,
        assetId: existing.id,
        status: existing.processingStatus,
        durationMs: processed.durationMs,
        filename,
      };
    }

    // Create PENDING row first (DB before storage finalization)
    let media: StudioMedia;
    try {
      media = await db.studioMedia.create({
        data: {
          projectId: input.projectId,
          filename,
          filenameBase: filenameBase(filename),
          mimeType: mime,
          byteSize: buf.byteLength,
          contentSha256: processed.contentSha256,
          width: processed.width,
          height: processed.height,
          orientation: processed.orientation,
          captureAt: processed.captureAt,
          visibility: "INTERNAL",
          processingStatus: "PENDING",
          uploadBatchId: input.uploadBatchId ?? null,
          r2KeyFull: null,
          urlFull: null,
        },
      });
    } catch (err) {
      if (
        err instanceof PrismaNS.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const raced = await db.studioMedia.findFirst({
          where: {
            projectId: input.projectId,
            contentSha256: processed.contentSha256,
          },
          select: { id: true, processingStatus: true },
        });
        if (raced) {
          return {
            ok: true,
            created: false,
            duplicate: true,
            assetId: raced.id,
            status: raced.processingStatus,
            durationMs: processed.durationMs,
            filename,
          };
        }
        throw conflictError("Duplicate asset checksum", input.correlationId);
      }
      throw err;
    }

    await recordAssetActivity(db, {
      projectId: input.projectId,
      assetId: media.id,
      eventType: "asset.ingestion_started",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
      meta: { filename, contentSha256: processed.contentSha256 },
    });

    try {
      assertMediaStatusTransition(media.processingStatus, "UPLOADING");
      media = await db.studioMedia.update({
        where: { id: media.id },
        data: {
          processingStatus: "UPLOADING",
          processingAttempts: { increment: 1 },
        },
      });

      const sourceKey = studioOsAssetKey({
        projectId: input.projectId,
        assetId: media.id,
        part: "source",
      });
      const thumbKey = studioOsAssetKey({
        projectId: input.projectId,
        assetId: media.id,
        part: "thumbnail.webp",
      });
      const webKey = studioOsAssetKey({
        projectId: input.projectId,
        assetId: media.id,
        part: "web.webp",
      });

      // Upload original bytes (not re-encoded archive) as source
      const sourcePut = await putAssetObject({
        key: sourceKey,
        body: buf,
        contentType: mime,
      });

      assertMediaStatusTransition("UPLOADING", "UPLOADED");
      await recordAssetActivity(db, {
        projectId: input.projectId,
        assetId: media.id,
        eventType: "asset.uploaded",
        actor: actor.subjectId ?? actor.role,
        correlationId: input.correlationId,
        meta: { key: sourceKey, backend: sourcePut.backend },
      });

      assertMediaStatusTransition("UPLOADED", "PROCESSING");
      media = await db.studioMedia.update({
        where: { id: media.id },
        data: {
          processingStatus: "PROCESSING",
          r2KeyFull: sourceKey,
          urlFull: publicAssetUrl(sourceKey, sourcePut.url),
        },
      });

      await recordAssetActivity(db, {
        projectId: input.projectId,
        assetId: media.id,
        eventType: "asset.processing_started",
        actor: actor.subjectId ?? actor.role,
        correlationId: input.correlationId,
      });

      const thumb = processed.derivatives.find((d) => d.kind === "THUMB");
      const web = processed.derivatives.find((d) => d.kind === "WEB_FULL");
      if (!thumb || !web) {
        throw validationError("Required derivatives missing");
      }

      const thumbPut = await putAssetObject({
        key: thumbKey,
        body: thumb.buffer,
        contentType: thumb.contentType,
      });
      const webPut = await putAssetObject({
        key: webKey,
        body: web.buffer,
        contentType: web.contentType,
      });

      if (!(await assetObjectExists(sourceKey))) {
        throw validationError("Source object missing after upload");
      }

      await db.$transaction(async (tx) => {
        await tx.studioMediaDerivative.upsert({
          where: {
            mediaId_kind: { mediaId: media.id, kind: "THUMB" },
          },
          create: {
            mediaId: media.id,
            kind: "THUMB",
            r2Key: thumbKey,
            width: thumb.width,
            height: thumb.height,
            bytes: thumb.bytes,
          },
          update: {
            r2Key: thumbKey,
            width: thumb.width,
            height: thumb.height,
            bytes: thumb.bytes,
          },
        });
        await tx.studioMediaDerivative.upsert({
          where: {
            mediaId_kind: { mediaId: media.id, kind: "WEB_FULL" },
          },
          create: {
            mediaId: media.id,
            kind: "WEB_FULL",
            r2Key: webKey,
            width: web.width,
            height: web.height,
            bytes: web.bytes,
          },
          update: {
            r2Key: webKey,
            width: web.width,
            height: web.height,
            bytes: web.bytes,
          },
        });

        assertMediaStatusTransition("PROCESSING", "READY");
        await tx.studioMedia.update({
          where: { id: media.id },
          data: {
            processingStatus: "READY",
            processingError: null,
            lastProcessedAt: new Date(),
            r2KeyThumb: thumbKey,
            urlThumb: publicAssetUrl(thumbKey, thumbPut.url),
            r2KeyFull: sourceKey,
            urlFull: publicAssetUrl(sourceKey, sourcePut.url),
            // keep web key discoverable via derivatives; full web also mirrored on urlFull? keep source on urlFull
          },
        });
      });

      // Attach web derivative URL note via activity (urlFull remains source)
      void webPut;

      await recordAssetActivity(db, {
        projectId: input.projectId,
        assetId: media.id,
        eventType: "asset.processing_completed",
        actor: actor.subjectId ?? actor.role,
        correlationId: input.correlationId,
        meta: {
          thumbKey,
          webKey,
          durationMs: processed.durationMs,
        },
      });
      await recordAssetActivity(db, {
        projectId: input.projectId,
        assetId: media.id,
        eventType: "asset.ready",
        actor: actor.subjectId ?? actor.role,
        correlationId: input.correlationId,
      });

      return {
        ok: true,
        created: true,
        duplicate: false,
        assetId: media.id,
        status: "READY",
        durationMs: processed.durationMs,
        filename,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Processing failed";
      await db.studioMedia.update({
        where: { id: media.id },
        data: {
          processingStatus: "FAILED",
          processingError: message.slice(0, 500),
          lastProcessedAt: new Date(),
        },
      });
      await recordAssetActivity(db, {
        projectId: input.projectId,
        assetId: media.id,
        eventType: "asset.processing_failed",
        actor: actor.subjectId ?? actor.role,
        correlationId: input.correlationId,
        meta: { error: message.slice(0, 200) },
      });
      return { ok: false, filename, error: message, assetId: media.id };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ingest failed";
    return { ok: false, filename, error: message };
  }
}

export async function ingestDirectory(
  db: AssetDb,
  actor: AuthzActor,
  input: {
    projectId: string;
    sourceDir: string;
    recursive?: boolean;
    dryRun?: boolean;
    execute?: boolean;
    correlationId?: string;
    uploadBatchId?: string;
  }
) {
  requireWrite(actor, { type: "project", id: input.projectId });
  if (!input.dryRun && !input.execute) {
    throw validationError("Pass dryRun:true or execute:true explicitly");
  }

  const plan = await planIngestDirectory({
    sourceDir: input.sourceDir,
    recursive: input.recursive,
  });

  if (input.dryRun) {
    return {
      mode: "dry-run" as const,
      backend: plan.backend,
      planned: plan.files.length,
      files: plan.files,
      results: [] as IngestFileResult[],
    };
  }

  const batchId = input.uploadBatchId ?? `batch-${Date.now()}`;
  const results: IngestFileResult[] = [];
  for (const file of plan.files) {
    if (file.action !== "ingest") continue;
    const result = await ingestLocalImage(db, actor, {
      projectId: input.projectId,
      filePath: file.absolutePath,
      sourceRoot: input.sourceDir,
      uploadBatchId: batchId,
      correlationId: input.correlationId,
    });
    results.push(result);
  }

  return {
    mode: "execute" as const,
    backend: plan.backend,
    planned: plan.files.length,
    files: plan.files,
    results,
    uploadBatchId: batchId,
  };
}

export async function retryFailedAsset(
  db: AssetDb,
  actor: AuthzActor,
  input: {
    assetId: string;
    sourceFilePath: string;
    sourceRoot: string;
    correlationId?: string;
  }
) {
  requireWrite(actor, { type: "asset", id: input.assetId });
  const media = await db.studioMedia.findUnique({ where: { id: input.assetId } });
  if (!media) throw notFoundError("Asset not found");
  if (!canRetryFailed(media.processingStatus)) {
    throw validationError("Only FAILED assets can be retried");
  }

  // Reset to PENDING then re-ingest by deleting failed row checksum lock... keep same id path:
  // Clear checksum temporarily? Simpler: delete failed record and re-ingest, OR reset status and re-run uploads.
  await db.studioMedia.update({
    where: { id: media.id },
    data: {
      processingStatus: "PENDING",
      processingError: null,
      contentSha256: null,
    },
  });
  // Remove unique row then re-ingest into same logical flow by creating new — prefer re-process in place:
  // Re-create checksum during ingestLocalImage which creates NEW row. Better: dedicated retry path.

  // Delete and re-ingest for clean recovery (dev-safe; FAILED only).
  await db.studioMediaDerivative.deleteMany({ where: { mediaId: media.id } });
  await db.studioMedia.delete({ where: { id: media.id } });

  return ingestLocalImage(db, actor, {
    projectId: media.projectId,
    filePath: input.sourceFilePath,
    sourceRoot: input.sourceRoot,
    correlationId: input.correlationId,
    skipStableCheck: true,
  });
}

function guessMime(filename: string) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".tif" || ext === ".tiff") return "image/tiff";
  return "image/jpeg";
}
