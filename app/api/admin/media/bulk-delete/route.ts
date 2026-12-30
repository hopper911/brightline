import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Delete MediaAsset rows that are not linked to work projects / heroes / delivery.
 * Optionally unlink from ProjectMedia first when `unlinkLinked: true`.
 * Does not delete R2 objects.
 */
export async function POST(req: Request) {
  try {
    const isAdmin = await authorizeAdminRequest(req);
    if (!isAdmin) {
      return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    }
    const csrf = rejectCrossSiteMutation(req);
    if (csrf) return csrf;

    const body = (await req.json()) as {
      ids?: string[];
      unlinkLinked?: boolean;
    };
    const ids = Array.isArray(body.ids)
      ? [...new Set(body.ids.map((id) => String(id || "").trim()).filter(Boolean))]
      : [];
    if (!ids.length) {
      return NextResponse.json({ ok: false, error: "ids required." }, { status: 400 });
    }
    if (ids.length > 200) {
      return NextResponse.json({ ok: false, error: "Max 200 ids per request." }, { status: 400 });
    }

    const unlinkLinked = body.unlinkLinked === true;
    const deleted: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const id of ids) {
      // Synthetic background rows are not MediaAsset ids
      if (id.includes(":")) {
        skipped.push({ id, reason: "synthetic_background_ref" });
        continue;
      }

      const asset = await prisma.mediaAsset.findUnique({
        where: { id },
        select: {
          id: true,
          projectMedia: { select: { projectId: true } },
          heroFor: { select: { id: true } },
          deliveryPackageItems: { select: { id: true }, take: 1 },
          studioHeroFor: { select: { id: true }, take: 1 },
          designCoverFor: { select: { id: true }, take: 1 },
        },
      });
      if (!asset) {
        skipped.push({ id, reason: "not_found" });
        continue;
      }

      if (asset.deliveryPackageItems.length || asset.studioHeroFor.length || asset.designCoverFor.length) {
        skipped.push({ id, reason: "protected_link" });
        continue;
      }

      if (asset.heroFor.length) {
        if (!unlinkLinked) {
          skipped.push({ id, reason: "is_hero" });
          continue;
        }
        await prisma.workProject.updateMany({
          where: { heroMediaId: id },
          data: { heroMediaId: null },
        });
      }

      if (asset.projectMedia.length) {
        if (!unlinkLinked) {
          skipped.push({ id, reason: "in_gallery" });
          continue;
        }
        await prisma.projectMedia.deleteMany({ where: { mediaId: id } });
      }

      await prisma.mediaAsset.delete({ where: { id } });
      deleted.push(id);
    }

    return NextResponse.json({
      ok: true,
      deletedCount: deleted.length,
      deleted,
      skipped,
    });
  } catch (err: unknown) {
    console.error("MEDIA_BULK_DELETE_ERROR", err);
    const message = err instanceof Error ? err.message : "Failed to delete media.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
