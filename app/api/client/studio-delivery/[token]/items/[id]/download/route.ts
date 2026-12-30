import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import { prisma } from "@/lib/prisma";
import {
  getDeliveryByAccessToken,
  recordDownloadActivity,
} from "@/lib/modules/delivery";
import { resolveLocalAssetPath } from "@/lib/modules/delivery/local-stream";
import { isStudioOsDevAssetKey } from "@/lib/modules/assets/keys";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string; id: string }> }
) {
  const { token, id } = await context.params;
  try {
    const pkg = await getDeliveryByAccessToken(prisma, token);
    const item = pkg.items.find((i) => i.id === id);
    if (!item) {
      return NextResponse.json({ ok: false, error: "Item not found." }, { status: 404 });
    }

    const key =
      item.media.derivatives.find((d) => d.kind === "WEB_FULL")?.r2Key ??
      item.media.r2KeyFull;
    if (!key || !isStudioOsDevAssetKey(key)) {
      return NextResponse.json({ ok: false, error: "Asset unavailable." }, { status: 404 });
    }

    // Block path traversal via key validation inside resolveLocalAssetPath
    const full = await resolveLocalAssetPath(key);
    const buf = await fs.readFile(full);

    await recordDownloadActivity(prisma, {
      projectId: pkg.studioProjectId,
      packageId: pkg.id,
      mediaId: item.studioMediaId,
      actor: `delivery:${pkg.id}`,
    });

    const safeName = item.media.filename.replace(/[^\w.\-]+/g, "_");
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": item.media.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    return NextResponse.json({ ok: false, error: "Download failed." }, { status: 404 });
  }
}
