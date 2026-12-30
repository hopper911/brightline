import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import { loadStudioClientGallerySession } from "@/lib/modules/galleries/client-session";
import { resolveLocalAssetPath } from "@/lib/modules/delivery/local-stream";
import { isStudioOsDevAssetKey } from "@/lib/modules/assets/keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ mediaId: string }> }
) {
  const session = await loadStudioClientGallerySession();
  if (!session.ok) {
    return NextResponse.json(
      { ok: false, error: session.error },
      { status: session.status }
    );
  }

  const { mediaId } = await context.params;
  const link = session.gallery.media.find((m) => m.mediaId === mediaId);
  if (!link) {
    return NextResponse.json({ ok: false, error: "Media not in gallery." }, { status: 404 });
  }

  const url = new URL(req.url);
  const prefer = url.searchParams.get("variant") === "thumb" ? "THUMB" : "WEB_FULL";
  const derivative = link.media.derivatives.find((d) => d.kind === prefer);
  const key =
    derivative?.r2Key ??
    (prefer === "THUMB" ? link.media.r2KeyThumb : link.media.r2KeyFull) ??
    link.media.r2KeyFull;

  if (!key || !isStudioOsDevAssetKey(key)) {
    return NextResponse.json({ ok: false, error: "Asset unavailable." }, { status: 404 });
  }

  try {
    const full = await resolveLocalAssetPath(key);
    const buf = await fs.readFile(full);
    const contentType =
      prefer === "THUMB" || key.endsWith(".webp")
        ? "image/webp"
        : link.media.mimeType || "application/octet-stream";
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
  }
}
