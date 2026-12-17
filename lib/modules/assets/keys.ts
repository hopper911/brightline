/**
 * Studio OS private project asset keys.
 * Always under studio-os/dev/ for Day 6 isolation — never customer PII in keys.
 */
export const STUDIO_OS_ASSET_PREFIX = "studio-os/dev/";

export function studioOsAssetKey(input: {
  projectId: string;
  assetId: string;
  part: "source" | "thumbnail.webp" | "web.webp";
}) {
  const projectId = sanitizeId(input.projectId);
  const assetId = sanitizeId(input.assetId);
  return `${STUDIO_OS_ASSET_PREFIX}projects/${projectId}/assets/${assetId}/${input.part}`;
}

function sanitizeId(id: string) {
  return id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "unknown";
}

export function isStudioOsDevAssetKey(key: string) {
  const clean = key.trim().replace(/^\/+/, "").toLowerCase();
  return clean.startsWith(STUDIO_OS_ASSET_PREFIX) && !clean.includes("..");
}
