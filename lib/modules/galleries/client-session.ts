import { createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { timingSafeEqual } from "@/lib/crypto-buffer";
import { prisma } from "@/lib/prisma";
import { isStudioGalleryClientViewable } from "./service";

export const STUDIO_CLIENT_GALLERY_SESSION_COOKIE = "studio_client_gallery_session";
export const STUDIO_CLIENT_GALLERY_SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7;
const COOKIE_VERSION = "v1";

function getSigningSecret(): string | null {
  const dedicated = process.env.CLIENT_GALLERY_SESSION_SECRET?.trim();
  if (dedicated) return dedicated;
  const admin = process.env.ADMIN_SESSION_SECRET?.trim();
  if (admin) {
    return createHmac("sha256", "brightline-studio-client-gallery-session-v1")
      .update(admin)
      .digest("hex");
  }
  const accessCode = process.env.ADMIN_ACCESS_CODE?.trim();
  if (!accessCode) return null;
  return createHmac("sha256", "brightline-studio-client-gallery-session-v1")
    .update(accessCode)
    .digest("hex");
}

export function createStudioClientGallerySessionToken(galleryId: string): string | null {
  const secret = getSigningSecret();
  const id = galleryId.trim();
  if (!secret || !id) return null;
  const exp = Math.floor(Date.now() / 1000) + STUDIO_CLIENT_GALLERY_SESSION_MAX_AGE_SEC;
  const nonce = randomBytes(12).toString("hex");
  const payload = `${COOKIE_VERSION}.${exp}.${id}.${nonce}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyStudioClientGallerySessionToken(
  raw: string | null | undefined
): { ok: true; galleryId: string } | { ok: false } {
  const token = raw?.trim();
  if (!token) return { ok: false };
  const secret = getSigningSecret();
  if (!secret) return { ok: false };

  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== COOKIE_VERSION) return { ok: false };

  const exp = Number(parts[1]);
  const galleryId = parts[2] ?? "";
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) || !galleryId) {
    return { ok: false };
  }

  const payload = `${parts[0]}.${parts[1]}.${parts[2]}.${parts[3]}`;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const provided = parts[4] ?? "";
  try {
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false };
    return { ok: true, galleryId };
  } catch {
    return { ok: false };
  }
}

export async function openStudioGallerySessionByAccessCode(accessCode: string) {
  const code = accessCode.trim();
  if (!code) {
    return { ok: false as const, status: 400, error: "Access code required." };
  }

  const gallery = await prisma.studioGallery.findUnique({
    where: { accessCode: code },
    select: {
      id: true,
      status: true,
      title: true,
      revision: true,
      projectId: true,
      expiresAt: true,
    },
  });

  if (!gallery) {
    return { ok: false as const, status: 404, error: "That access code is not valid." };
  }
  if (gallery.expiresAt && gallery.expiresAt.getTime() < Date.now()) {
    return { ok: false as const, status: 410, error: "That access code has expired." };
  }
  if (!isStudioGalleryClientViewable(gallery.status)) {
    return {
      ok: false as const,
      status: 403,
      error: "This gallery is not available for viewing.",
    };
  }

  const token = createStudioClientGallerySessionToken(gallery.id);
  if (!token) {
    return { ok: false as const, status: 500, error: "Session signing unavailable." };
  }

  return { ok: true as const, gallery, token };
}

export async function loadStudioClientGallerySession() {
  const jar = await cookies();
  const verified = verifyStudioClientGallerySessionToken(
    jar.get(STUDIO_CLIENT_GALLERY_SESSION_COOKIE)?.value
  );
  if (!verified.ok) {
    return { ok: false as const, status: 401, error: "Access session required." };
  }

  const gallery = await prisma.studioGallery.findUnique({
    where: { id: verified.galleryId },
    include: {
      media: {
        orderBy: { sortOrder: "asc" },
        include: {
          media: {
            include: {
              derivatives: { where: { kind: { in: ["THUMB", "WEB_FULL"] } } },
            },
          },
        },
      },
      project: { select: { id: true, title: true, client: true } },
    },
  });

  if (!gallery) {
    return { ok: false as const, status: 404, error: "Gallery not found." };
  }
  if (!isStudioGalleryClientViewable(gallery.status)) {
    return {
      ok: false as const,
      status: 403,
      error: "This gallery is not available for viewing.",
    };
  }

  return { ok: true as const, gallery };
}
