import { NextResponse } from "next/server";
import type { StudioMediaProcessingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import { listProjectAssets, ingestDirectory } from "@/lib/modules/assets/service";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = new Set([
  "PENDING",
  "UPLOADING",
  "UPLOADED",
  "PROCESSING",
  "READY",
  "FAILED",
]);

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const { projectId } = await context.params;
  const url = new URL(req.url);
  const statusRaw = url.searchParams.get("status");
  const status =
    statusRaw && STATUSES.has(statusRaw)
      ? (statusRaw as StudioMediaProcessingStatus)
      : undefined;
  const q = url.searchParams.get("q") ?? undefined;

  try {
    const result = await listProjectAssets(prisma, adminCrmActor(), {
      projectId,
      status,
      q: q || undefined,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("studio project assets list failed", err);
    return NextResponse.json({ ok: false, error: "Failed to list assets." }, { status: 500 });
  }
}

/**
 * POST — directory ingest (local processing). Body:
 * { sourceDir, dryRun?, execute?, recursive? }
 * Remote R2 writes are blocked unless STUDIO_OS_ALLOW_R2_INGEST=1.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  const { projectId } = await context.params;
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const sourceDir = typeof body.sourceDir === "string" ? body.sourceDir : "";
  if (!sourceDir.trim()) {
    return NextResponse.json({ ok: false, error: "sourceDir is required." }, { status: 400 });
  }

  try {
    const result = await ingestDirectory(prisma, adminCrmActor(), {
      projectId,
      sourceDir,
      recursive: body.recursive === true,
      dryRun: body.dryRun === true,
      execute: body.execute === true,
      correlationId:
        typeof body.correlationId === "string" ? body.correlationId : undefined,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("studio project assets ingest failed", err);
    return NextResponse.json({ ok: false, error: "Ingest failed." }, { status: 500 });
  }
}
