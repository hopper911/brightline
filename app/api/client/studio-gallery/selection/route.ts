import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadStudioClientGallerySession } from "@/lib/modules/galleries/client-session";
import { updateSelections } from "@/lib/modules/galleries";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await loadStudioClientGallerySession();
  if (!session.ok) {
    return NextResponse.json(
      { ok: false, error: session.error },
      { status: session.status }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const selectionsRaw = Array.isArray(body.selections) ? body.selections : [];
  const selections = selectionsRaw
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const r = row as Record<string, unknown>;
      if (typeof r.mediaId !== "string") return null;
      return {
        mediaId: r.mediaId,
        selected: r.selected === true,
        feedback: typeof r.feedback === "string" ? r.feedback : undefined,
      };
    })
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  try {
    const result = await updateSelections(prisma, {
      galleryId: session.gallery.id,
      selections,
      submit: body.submit === true,
      galleryFeedback:
        typeof body.galleryFeedback === "string" ? body.galleryFeedback : undefined,
      actorId: `client:${session.gallery.id}`,
      correlationId:
        typeof body.correlationId === "string" ? body.correlationId : undefined,
    });
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("selection update failed", err);
    return NextResponse.json({ ok: false, error: "Selection failed." }, { status: 500 });
  }
}
