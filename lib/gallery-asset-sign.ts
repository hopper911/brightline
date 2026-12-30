import { isPlatformFeatureEnabled } from "@/lib/platform/features";
import { signGalleryAssetViaMediaService } from "@/lib/platform/media/integrations/gallery-asset-sign";
import { defaultMediaService } from "@/lib/platform/media/server";
import { signGet } from "@/lib/storage-r2";

/** Signing lives apart from image encoding so read-only callers do not bundle sharp. */
export async function signGalleryAsset(key: string | null | undefined, expiresIn = 3600) {
  if (!key) return null;

  if (isPlatformFeatureEnabled("media")) {
    return signGalleryAssetViaMediaService(defaultMediaService, {
      objectKey: key,
      expiresInSeconds: expiresIn,
    });
  }

  // Legacy path — unchanged until full migration (Phase 3E-1 flag off by default).
  return signGet({ key, expiresIn });
}
