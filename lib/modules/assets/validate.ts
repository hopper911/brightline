import path from "node:path";
import { promises as fs } from "node:fs";
import { isAllowedImageUpload } from "@/lib/upload-mime";
import {
  MAX_SOURCE_BYTES,
  SUPPORTED_IMAGE_EXTENSIONS,
} from "./derivatives";
import { validationError } from "@/lib/shared/errors/app-error";

const MAGIC: Array<{ mime: string; bytes: number[] }> = [
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/webp", bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF….WEBP checked later
  { mime: "image/tiff", bytes: [0x49, 0x49, 0x2a, 0x00] },
  { mime: "image/tiff", bytes: [0x4d, 0x4d, 0x00, 0x2a] },
];

export function assertSafeSourcePath(sourceRoot: string, candidate: string) {
  const root = path.resolve(sourceRoot);
  const resolved = path.resolve(candidate);
  if (resolved.includes("\0") || root.includes("\0")) {
    throw validationError("Invalid path");
  }
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw validationError("Path escapes authorized source directory");
  }
  return resolved;
}

export async function assertNotSymlinkOutsideRoot(
  sourceRoot: string,
  filePath: string
) {
  // Compare realpaths on both sides — macOS /tmp → /private/tmp must not false-fail.
  const rootReal = await fs.realpath(path.resolve(sourceRoot));
  const real = await fs.realpath(path.resolve(filePath));
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
    throw validationError("Symbolic link escapes authorized source directory");
  }
  return real;
}

export function extensionAllowed(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  return SUPPORTED_IMAGE_EXTENSIONS.has(ext);
}

export function detectMimeFromMagic(buf: Buffer): string | null {
  for (const m of MAGIC) {
    if (buf.length >= m.bytes.length && m.bytes.every((b, i) => buf[i] === b)) {
      if (m.mime === "image/webp") {
        if (buf.length >= 12 && buf.toString("ascii", 8, 12) === "WEBP") {
          return "image/webp";
        }
        continue;
      }
      return m.mime;
    }
  }
  return null;
}

export function assertAllowedImageMime(mime: string | null | undefined) {
  const allowed = isAllowedImageUpload(mime);
  if (!allowed) {
    throw validationError("Unsupported or forbidden image MIME type");
  }
  return allowed;
}

export function assertSourceSize(byteLength: number) {
  if (byteLength <= 0) throw validationError("Empty file");
  if (byteLength > MAX_SOURCE_BYTES) {
    throw validationError(`File exceeds ${MAX_SOURCE_BYTES} byte limit`);
  }
}

/** Skip files that appear to still be written (size changed across short wait). */
export async function assertFileStable(filePath: string, waitMs = 150) {
  const a = (await fs.stat(filePath)).size;
  await new Promise((r) => setTimeout(r, waitMs));
  const b = (await fs.stat(filePath)).size;
  if (a !== b) {
    throw validationError("File still changing; wait for Lightroom export to finish");
  }
}
