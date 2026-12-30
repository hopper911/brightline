/** Bright Line derivative targets for Studio OS Day 6. */

export type DerivativeSpec = {
  kind: "THUMB" | "WEB_FULL";
  longEdge: number;
  quality: number;
  format: "webp";
};

export const DERIVATIVE_SPECS: readonly DerivativeSpec[] = [
  { kind: "THUMB", longEdge: 800, quality: 65, format: "webp" },
  { kind: "WEB_FULL", longEdge: 2400, quality: 80, format: "webp" },
] as const;

export const MAX_SOURCE_BYTES = 80 * 1024 * 1024; // 80 MiB
export const MAX_PIXELS = 80_000_000; // protect Sharp from pathological images

export const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".tif",
  ".tiff",
]);
