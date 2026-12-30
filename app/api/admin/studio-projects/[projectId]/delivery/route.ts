import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import {
  createDeliveryFromApprovedGallery,
  publishDeliveryPackage,
  listProjectDeliveries,
} from "@/lib/modules/delivery";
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
    const packages = await listProjectDeliveries(prisma, adminCrmActor(), projectId);
    return NextResponse.json({ ok: true, packages });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    return NextResponse.json({ ok: false, error: "Failed to list deliveries." }, { status: 500 });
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

  const action = typeof body.action === "string" ? body.action : "create";

  try {
    if (action === "publish") {
      const packageId = typeof body.packageId === "string" ? body.packageId : "";
      if (!packageId) {
        return NextResponse.json({ ok: false, error: "packageId required." }, { status: 400 });
      }
      const pkg = await publishDeliveryPackage(
        prisma,
        adminCrmActor(),
        packageId,
        typeof body.correlationId === "string" ? body.correlationId : undefined
      );
      if (pkg.studioProjectId !== projectId) {
        return NextResponse.json({ ok: false, error: "Package not on project." }, { status: 404 });
      }
      return NextResponse.json({ ok: true, package: pkg });
    }

    const galleryId = typeof body.galleryId === "string" ? body.galleryId : "";
    const expectedRevision =
      typeof body.expectedRevision === "number"
        ? body.expectedRevision
        : Number(body.expectedRevision);
    if (!galleryId || !Number.isFinite(expectedRevision)) {
      return NextResponse.json(
        { ok: false, error: "galleryId and expectedRevision required." },
        { status: 400 }
      );
    }
    const pkg = await createDeliveryFromApprovedGallery(prisma, adminCrmActor(), {
      galleryId,
      expectedRevision,
      correlationId:
        typeof body.correlationId === "string" ? body.correlationId : undefined,
    });
    if (pkg.studioProjectId !== projectId) {
      return NextResponse.json({ ok: false, error: "Package not on project." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, package: pkg });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("delivery action failed", err);
    return NextResponse.json({ ok: false, error: "Delivery action failed." }, { status: 500 });
  }
}
