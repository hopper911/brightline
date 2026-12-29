import sharp, { type Metadata as SharpMetadata } from "sharp";
import { createHash } from "node:crypto";
import {
  DERIVATIVE_SPECS,
  MAX_PIXELS,
  type DerivativeSpec,
} from "./derivatives";
import { validationError } from "@/lib/shared/errors/app-error";
import type { MediaOrientation } from "@prisma/client";

export type ProcessedDerivative = {
  kind: DerivativeSpec["kind"];
  buffer: Buffer;
  width: number;
  height: number;
  bytes: number;
  contentType: string;
};

export type ProcessSourceResult = {
  contentSha256: string;
  width: number;
  height: number;
  orientation: MediaOrientation;
  captureAt: Date | null;
  /** Source with EXIF orientation applied (no recompress of archive). */
  orientedSource: Buffer;
  derivatives: ProcessedDerivative[];
  durationMs: number;
};

function orientationFromDims(width: number, height: number): MediaOrientation {
  if (!width || !height) return "LANDSCAPE";
  const ratio = width / height;
  if (ratio > 2.2) return "PANORAMIC";
  if (Math.abs(ratio - 1) < 0.05) return "SQUARE";
  return width >= height ? "LANDSCAPE" : "PORTRAIT";
}

async function resizeLongEdge(
  source: Buffer,
  longEdge: number,
  quality: number
): Promise<{ buffer: Buffer; width: number; height: number }> {
  const img = sharp(source, { failOn: "none", limitInputPixels: MAX_PIXELS }).rotate();
  const meta = await img.metadata();
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (!w || !h) {
    throw validationError("Unable to read image dimensions");
  }
  const pipeline =
    w >= h
      ? img.resize({ width: longEdge, withoutEnlargement: true })
      : img.resize({ height: longEdge, withoutEnlargement: true });

  const buffer = await pipeline
    .webp({ quality })
    .withMetadata({ orientation: undefined }) // strip orientation; already rotated
    .toBuffer();

  // Strip GPS / sensitive EXIF from web derivatives (re-encode without metadata)
  const cleaned = await sharp(buffer, { failOn: "none" })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: cleaned.data,
    width: cleaned.info.width,
    height: cleaned.info.height,
  };
}

export async function processSourceImage(
  source: Buffer
): Promise<ProcessSourceResult> {
  const started = Date.now();
  const contentSha256 = createHash("sha256").update(source).digest("hex");

  let meta: SharpMetadata;
  try {
    meta = await sharp(source, {
      failOn: "none",
      limitInputPixels: MAX_PIXELS,
    }).metadata();
  } catch {
    throw validationError("Malformed or unsupported image");
  }

  const pixels = (meta.width ?? 0) * (meta.height ?? 0);
  if (pixels > MAX_PIXELS) {
    throw validationError("Image pixel dimensions exceed safe limit");
  }

  // Apply orientation once for consistent derivatives; keep as PNG/JPEG buffer lossless-ish via sharp rotate
  const oriented = await sharp(source, {
    failOn: "none",
    limitInputPixels: MAX_PIXELS,
  })
    .rotate()
    .toBuffer({ resolveWithObject: true });

  const width = oriented.info.width;
  const height = oriented.info.height;
  const orientation = orientationFromDims(width, height);

  let captureAt: Date | null = null;
  const exifDate = meta.exif ? undefined : undefined;
  void exifDate;
  if (meta.exif) {
    // Prefer IPTC/EXIF DateTimeOriginal when sharp exposes it via metadata
  }
  // sharp metadata may include `exif` buffer only; capture date optional
  captureAt = null;

  const derivatives: ProcessedDerivative[] = [];
  for (const spec of DERIVATIVE_SPECS) {
    const out = await resizeLongEdge(
      oriented.data,
      spec.longEdge,
      spec.quality
    );
    derivatives.push({
      kind: spec.kind,
      buffer: out.buffer,
      width: out.width,
      height: out.height,
      bytes: out.buffer.byteLength,
      contentType: "image/webp",
    });
  }

  return {
    contentSha256,
    width,
    height,
    orientation,
    captureAt,
    orientedSource: oriented.data,
    derivatives,
    durationMs: Date.now() - started,
  };
}
