import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { getAdminGalleryDetail } from "@/lib/admin-gallery-detail";
import { deleteObject } from "@/lib/storage-r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function deleteR2KeyBestEffort(key: string | null | undefined) {
  const clean = key?.trim();
  if (!clean || clean.includes("..")) return;
  try {
    await deleteObject(clean);
  } catch {
    // Missing object is fine — admin may be cleaning broken/orphan rows.
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const isAdmin = await authorizeAdminRequest(req);
  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const { id: galleryId } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { imageId?: string };
  const imageId = body.imageId?.trim();
  if (!imageId) {
    return NextResponse.json({ ok: false, error: "imageId is required." }, { status: 400 });
  }

  const image = await prisma.galleryImage.findFirst({
    where: { id: imageId, galleryId },
    select: {
      id: true,
      storageKey: true,
      lowResStorageKey: true,
    },
  });
  if (!image) {
    return NextResponse.json({ ok: false, error: "Image not found in this gallery." }, { status: 404 });
  }

  // Favorites have no FK cascade on imageId — clear them explicitly.
  await prisma.galleryFavorite.deleteMany({ where: { imageId: image.id } });
  await prisma.galleryImage.delete({ where: { id: image.id } });

  await Promise.all([
    deleteR2KeyBestEffort(image.storageKey),
    deleteR2KeyBestEffort(image.lowResStorageKey),
  ]);

  const gallery = await getAdminGalleryDetail(galleryId);
  return NextResponse.json({ ok: true, gallery });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const isAdmin = await authorizeAdminRequest(req);
  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const { id: galleryId } = await context.params;

  let body: {
    order?: string[];
    heroImageId?: string | null;
    alts?: Array<{ id: string; alt: string }>;
  };
  try {
    body = (await req.json()) as {
      order?: string[];
      heroImageId?: string | null;
      alts?: Array<{ id: string; alt: string }>;
    };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const order = Array.isArray(body.order) ? body.order.filter((x) => typeof x === "string") : [];
  const altUpdates = Array.isArray(body.alts)
    ? body.alts.filter(
        (row) => typeof row?.id === "string" && typeof row?.alt === "string"
      )
    : [];
  const heroImageId =
    body.heroImageId === undefined
      ? undefined
      : body.heroImageId === null
        ? null
        : String(body.heroImageId).trim() || null;

  const gallery = await prisma.gallery.findUnique({
    where: { id: galleryId },
    select: { id: true },
  });
  if (!gallery) {
    return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    if (order.length) {
      // Only update images that belong to this gallery.
      const images = await tx.galleryImage.findMany({
        where: { galleryId },
        select: { id: true },
      });
      const allowed = new Set(images.map((i) => i.id));
      const filtered = order.filter((id) => allowed.has(id));

      await Promise.all(
        filtered.map((id, idx) =>
          tx.galleryImage.update({
            where: { id },
            data: { sortOrder: idx },
          })
        )
      );
    }

    if (heroImageId !== undefined) {
      await tx.galleryImage.updateMany({
        where: { galleryId },
        data: { isHero: false },
      });
      if (heroImageId) {
        await tx.galleryImage.updateMany({
          where: { galleryId, id: heroImageId },
          data: { isHero: true },
        });
      }
    }

    if (altUpdates.length) {
      const images = await tx.galleryImage.findMany({
        where: { galleryId },
        select: { id: true },
      });
      const allowed = new Set(images.map((i) => i.id));
      await Promise.all(
        altUpdates
          .filter((row) => allowed.has(row.id))
          .map((row) =>
            tx.galleryImage.update({
              where: { id: row.id },
              data: { alt: row.alt.trim() || null },
            })
          )
      );
    }
  });

  const images = await prisma.galleryImage.findMany({
    where: { galleryId },
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json({ ok: true, images });
}

