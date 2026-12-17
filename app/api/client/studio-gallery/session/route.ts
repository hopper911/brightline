import { NextResponse } from "next/server";
import {
  openStudioGallerySessionByAccessCode,
  STUDIO_CLIENT_GALLERY_SESSION_COOKIE,
  STUDIO_CLIENT_GALLERY_SESSION_MAX_AGE_SEC,
} from "@/lib/modules/galleries/client-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }
  const accessCode = typeof body.accessCode === "string" ? body.accessCode : "";
  const result = await openStudioGallerySessionByAccessCode(accessCode);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status }
    );
  }

  const res = NextResponse.json({
    ok: true,
    galleryId: result.gallery.id,
    title: result.gallery.title,
    revision: result.gallery.revision,
  });
  res.cookies.set(STUDIO_CLIENT_GALLERY_SESSION_COOKIE, result.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STUDIO_CLIENT_GALLERY_SESSION_MAX_AGE_SEC,
  });
  return res;
}
