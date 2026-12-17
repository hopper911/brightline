import { NextResponse } from "next/server";
import { loadStudioClientGallerySession } from "@/lib/modules/galleries/client-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await loadStudioClientGallerySession();
  if (!session.ok) {
    return NextResponse.json(
      { ok: false, error: session.error },
      { status: session.status }
    );
  }

  const { gallery } = session;
  return NextResponse.json({
    ok: true,
    gallery: {
      id: gallery.id,
      title: gallery.title,
      status: gallery.status,
      revision: gallery.revision,
      clientFeedback: gallery.clientFeedback,
      selectionsSubmittedAt: gallery.selectionsSubmittedAt,
      projectTitle: gallery.project.title,
      media: gallery.media.map((m) => ({
        mediaId: m.mediaId,
        sortOrder: m.sortOrder,
        selectionState: m.selectionState,
        feedback: m.feedback,
        filename: m.media.filename,
        width: m.media.width,
        height: m.media.height,
        thumbKey:
          m.media.derivatives.find((d) => d.kind === "THUMB")?.r2Key ??
          m.media.r2KeyThumb,
        webKey:
          m.media.derivatives.find((d) => d.kind === "WEB_FULL")?.r2Key ??
          m.media.r2KeyFull,
      })),
    },
  });
}
