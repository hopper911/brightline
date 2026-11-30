import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { prisma } from "@/lib/prisma";
import { isAllowedImageUpload } from "@/lib/upload-mime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PART_SIZE = 3 * 1024 * 1024;

function guessContentType(fileName: string, raw?: string): string {
  if (raw?.trim()) return raw.trim();
  if (/\.png$/i.test(fileName)) return "image/png";
  if (/\.webp$/i.test(fileName)) return "image/webp";
  if (/\.gif$/i.test(fileName)) return "image/gif";
  if (/\.avif$/i.test(fileName)) return "image/avif";
  if (/\.heic$/i.test(fileName)) return "image/heic";
  if (/\.heif$/i.test(fileName)) return "image/heif";
  return "image/jpeg";
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  const { id: galleryId } = await context.params;
  const gallery = await prisma.gallery.findUnique({
    where: { id: galleryId },
    select: { id: true },
  });
  if (!gallery) {
    return NextResponse.json({ ok: false, error: "Gallery not found." }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    fileName?: string;
    contentType?: string;
    bytes?: number;
  };
  const fileName = body.fileName?.trim() || "image.jpg";
  const contentType = isAllowedImageUpload(guessContentType(fileName, body.contentType));
  if (!contentType) {
    return NextResponse.json(
      { ok: false, error: "Unsupported image type for gallery upload." },
      { status: 400 }
    );
  }

  const uploadId = randomBytes(12).toString("hex");
  const safeName = fileName.replace(/[^\w.-]/g, "-") || "image.jpg";
  const stagingPrefix = `client-galleries/${galleryId}/.parts/${uploadId}/`;
  const finalKey = `client-galleries/${galleryId}/${Date.now()}-${safeName}`;

  return NextResponse.json({
    ok: true,
    uploadId,
    stagingPrefix,
    finalKey,
    contentType,
    fileName: safeName,
    partSize: PART_SIZE,
    bytes: typeof body.bytes === "number" ? body.bytes : null,
  });
}
