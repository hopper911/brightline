import { concatNodeBuffers } from "@/lib/crypto-buffer";
import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { prisma } from "@/lib/prisma";
import { generateLowResForGalleryImage } from "@/lib/gallery-delivery-assets";
import { getAdminGalleryDetail } from "@/lib/admin-gallery-detail";
import { deleteObject, getObjectBuffer, putObjectBuffer } from "@/lib/storage-r2";
import { isAllowedImageUpload } from "@/lib/upload-mime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function assertGalleryStagingPrefix(prefix: string, galleryId: string): string {
  const clean = prefix.trim().replace(/^\/+/, "");
  const withSlash = clean.endsWith("/") ? clean : `${clean}/`;
  const expected = `client-galleries/${galleryId}/.parts/`;
  if (!withSlash.startsWith(expected) || withSlash.includes("..")) {
    throw Object.assign(new Error("Invalid staging prefix."), { status: 400 });
  }
  return withSlash;
}

function assertFinalKey(key: string, galleryId: string): string {
  const clean = key.trim().replace(/^\/+/, "");
  if (!clean.startsWith(`client-galleries/${galleryId}/`) || clean.includes("..") || clean.includes("/.parts/")) {
    throw Object.assign(new Error("Invalid final key."), { status: 400 });
  }
  return clean;
}

async function deleteStagingParts(stagingPrefix: string, totalParts: number) {
  await Promise.all(
    Array.from({ length: totalParts }, (_, i) => {
      const key = `${stagingPrefix}${String(i + 1).padStart(5, "0")}`;
      return deleteObject(key).catch(() => undefined);
    })
  );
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
  const body = (await req.json().catch(() => ({}))) as {
    stagingPrefix?: string;
    finalKey?: string;
    contentType?: string;
    fileName?: string;
    totalParts?: number;
    abort?: boolean;
  };

  const totalParts = Math.round(Number(body.totalParts) || 0);
  if (!body.stagingPrefix || totalParts < 1) {
    return NextResponse.json(
      { ok: false, error: "stagingPrefix and totalParts are required." },
      { status: 400 }
    );
  }

  let stagingPrefix: string;
  try {
    stagingPrefix = assertGalleryStagingPrefix(body.stagingPrefix, galleryId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid staging prefix.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  if (body.abort) {
    await deleteStagingParts(stagingPrefix, totalParts);
    return NextResponse.json({ ok: true, aborted: true });
  }

  const contentType = isAllowedImageUpload(body.contentType || "image/jpeg");
  if (!contentType) {
    return NextResponse.json({ ok: false, error: "Unsupported image type." }, { status: 400 });
  }
  if (!body.finalKey) {
    return NextResponse.json({ ok: false, error: "finalKey is required." }, { status: 400 });
  }

  let finalKey: string;
  try {
    finalKey = assertFinalKey(body.finalKey, galleryId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid final key.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  const gallery = await prisma.gallery.findUnique({
    where: { id: galleryId },
    select: { id: true },
  });
  if (!gallery) {
    return NextResponse.json({ ok: false, error: "Gallery not found." }, { status: 404 });
  }

  try {
    const chunks: Buffer[] = [];
    for (let i = 1; i <= totalParts; i++) {
      const partKey = `${stagingPrefix}${String(i).padStart(5, "0")}`;
      chunks.push(await getObjectBuffer(partKey));
    }
    const assembled = concatNodeBuffers(chunks);
    await putObjectBuffer({
      key: finalKey,
      body: assembled,
      contentType,
      access: "private",
    });
    await deleteStagingParts(stagingPrefix, totalParts);

    const maxRow = await prisma.galleryImage.aggregate({
      where: { galleryId },
      _max: { sortOrder: true },
    });
    const sortOrder = (maxRow._max.sortOrder ?? -1) + 1;
    const safeName = (body.fileName || finalKey.split("/").pop() || "image").replace(/[^\w.-]/g, "-");

    const image = await prisma.galleryImage.create({
      data: {
        galleryId,
        url: "",
        filename: safeName,
        sortOrder,
        storageKey: finalKey,
      },
    });

    try {
      await generateLowResForGalleryImage(image.id);
    } catch (err) {
      console.error("GALLERY_CHUNKED_FINALIZE_ERROR", err);
    }

    const detail = await getAdminGalleryDetail(galleryId);
    return NextResponse.json({ ok: true, imageId: image.id, key: finalKey, gallery: detail });
  } catch (err) {
    await deleteStagingParts(stagingPrefix, totalParts).catch(() => undefined);
    const message = err instanceof Error ? err.message : "Could not assemble upload.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
