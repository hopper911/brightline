import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import {
  createGallery,
  listProjectGalleries,
} from "@/lib/modules/galleries";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { projectId } = await context.params;
  try {
    const galleries = await listProjectGalleries(prisma, adminCrmActor(), projectId);
    return NextResponse.json({ ok: true, galleries });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("list galleries failed", err);
    return NextResponse.json({ ok: false, error: "Failed to list galleries." }, { status: 500 });
  }
}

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

  const mediaIds = Array.isArray(body.mediaIds)
    ? body.mediaIds.filter((id): id is string => typeof id === "string")
    : undefined;

  try {
    const gallery = await createGallery(prisma, adminCrmActor(), {
      projectId,
      title: typeof body.title === "string" ? body.title : undefined,
      mediaIds,
      correlationId:
        typeof body.correlationId === "string" ? body.correlationId : undefined,
    });
    return NextResponse.json({ ok: true, gallery });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("create gallery failed", err);
    return NextResponse.json({ ok: false, error: "Failed to create gallery." }, { status: 500 });
  }
}
