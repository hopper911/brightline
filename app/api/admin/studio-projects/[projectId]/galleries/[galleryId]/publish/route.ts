import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import { publishGallery, addGalleryAssets, decideGalleryApproval, getGallery } from "@/lib/modules/galleries";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string; galleryId: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { galleryId, projectId } = await context.params;
  try {
    const gallery = await getGallery(prisma, adminCrmActor(), galleryId);
    if (gallery.projectId !== projectId) {
      return NextResponse.json({ ok: false, error: "Gallery not on project." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, gallery });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    return NextResponse.json({ ok: false, error: "Failed to load gallery." }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string; galleryId: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  const { galleryId, projectId } = await context.params;
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const action = typeof body.action === "string" ? body.action : "publish";

  try {
    if (action === "addAssets") {
      const mediaIds = Array.isArray(body.mediaIds)
        ? body.mediaIds.filter((id): id is string => typeof id === "string")
        : [];
      const gallery = await addGalleryAssets(prisma, adminCrmActor(), {
        galleryId,
        mediaIds,
        correlationId:
          typeof body.correlationId === "string" ? body.correlationId : undefined,
      });
      if (gallery.projectId !== projectId) {
        return NextResponse.json({ ok: false, error: "Gallery not on project." }, { status: 404 });
      }
      return NextResponse.json({ ok: true, gallery });
    }

    if (action === "decide") {
      const decision = body.decision;
      if (
        decision !== "APPROVED" &&
        decision !== "CHANGES_REQUESTED" &&
        decision !== "REJECTED"
      ) {
        return NextResponse.json({ ok: false, error: "Invalid decision." }, { status: 400 });
      }
      const expectedRevision =
        typeof body.expectedRevision === "number"
          ? body.expectedRevision
          : Number(body.expectedRevision);
      if (!Number.isFinite(expectedRevision)) {
        return NextResponse.json(
          { ok: false, error: "expectedRevision required." },
          { status: 400 }
        );
      }
      const approval = await decideGalleryApproval(prisma, adminCrmActor(), {
        galleryId,
        decision,
        expectedRevision,
        note: typeof body.note === "string" ? body.note : undefined,
        correlationId:
          typeof body.correlationId === "string" ? body.correlationId : undefined,
        idempotencyKey:
          typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined,
      });
      return NextResponse.json({ ok: true, approval });
    }

    const gallery = await publishGallery(prisma, adminCrmActor(), {
      galleryId,
      correlationId:
        typeof body.correlationId === "string" ? body.correlationId : undefined,
    });
    if (gallery.projectId !== projectId) {
      return NextResponse.json({ ok: false, error: "Gallery not on project." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, gallery });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("gallery publish action failed", err);
    return NextResponse.json({ ok: false, error: "Gallery action failed." }, { status: 500 });
  }
}
