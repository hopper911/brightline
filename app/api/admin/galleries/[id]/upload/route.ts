import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { prisma } from "@/lib/prisma";
import { generateLowResForGalleryImage } from "@/lib/gallery-delivery-assets";
import { getAdminGalleryDetail } from "@/lib/admin-gallery-detail";
import { putObjectBuffer } from "@/lib/storage-r2";
import { isAllowedImageUpload } from "@/lib/upload-mime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Same-origin gallery still upload — avoids browser PUT → R2 “Failed to fetch”
 * when bucket CORS blocks the site origin (same pattern as work-project / image-port).
 * Stay under Vercel’s ~4.5MB body limit (FormData overhead).
 */
const MAX_BYTES = 3.5 * 1024 * 1024;

function guessContentType(file: File): string {
  if (file.type) return file.type;
  if (/\.png$/i.test(file.name)) return "image/png";
  if (/\.webp$/i.test(file.name)) return "image/webp";
  if (/\.gif$/i.test(file.name)) return "image/gif";
  if (/\.avif$/i.test(file.name)) return "image/avif";
  if (/\.heic$/i.test(file.name)) return "image/heic";
  if (/\.heif$/i.test(file.name)) return "image/heif";
  if (/\.jpe?g$/i.test(file.name)) return "image/jpeg";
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

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Expected multipart form data." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Missing file." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        error: "File is too large for one-shot upload. Use the chunked upload path.",
        code: "too_large",
        maxBytes: MAX_BYTES,
      },
      { status: 413 }
    );
  }

  const contentType = isAllowedImageUpload(guessContentType(file));
  if (!contentType) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Unsupported content type. Gallery stills must be images only (JPEG, PNG, WebP, GIF, AVIF, HEIC).",
      },
      { status: 400 }
    );
  }

  const safeName = file.name.replace(/[^\w.-]/g, "-") || "image.jpg";
  const key = `client-galleries/${galleryId}/${Date.now()}-${safeName}`;
  const body = Buffer.from(await file.arrayBuffer());

  const maxRow = await prisma.galleryImage.aggregate({
    where: { galleryId },
    _max: { sortOrder: true },
  });
  const sortOrder = (maxRow._max.sortOrder ?? -1) + 1;

  await putObjectBuffer({
    key,
    body,
    contentType,
    access: "private",
  });

  const image = await prisma.galleryImage.create({
    data: {
      galleryId,
      url: "",
      filename: safeName,
      sortOrder,
      storageKey: key,
    },
  });

  try {
    await generateLowResForGalleryImage(image.id);
  } catch (err) {
    console.error("GALLERY_UPLOAD_FINALIZE_ERROR", err);
    // Object + row exist; admin can retry Finalize.
  }

  const detail = await getAdminGalleryDetail(galleryId);
  return NextResponse.json({ ok: true, imageId: image.id, key, gallery: detail });
}
