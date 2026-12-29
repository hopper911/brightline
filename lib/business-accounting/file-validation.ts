export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

type AllowedType = {
  mime: string;
  extensions: string[];
  matches: (bytes: Buffer) => boolean;
};

function startsWith(bytes: Buffer, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((b, i) => bytes[offset + i] === b);
}

function looksLikeText(bytes: Buffer): boolean {
  const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
  if (sample.includes(0)) return false;
  return true;
}

const ZIP_SIGNATURES = [
  [0x50, 0x4b, 0x03, 0x04],
  [0x50, 0x4b, 0x05, 0x06],
  [0x50, 0x4b, 0x07, 0x08],
];

export const ALLOWED_TYPES: AllowedType[] = [
  { mime: "application/pdf", extensions: ["pdf"], matches: (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]) },
  { mime: "image/jpeg", extensions: ["jpg", "jpeg"], matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  {
    mime: "image/png",
    extensions: ["png"],
    matches: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    mime: "image/webp",
    extensions: ["webp"],
    matches: (b) => startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8),
  },
  {
    mime: "image/gif",
    extensions: ["gif"],
    matches: (b) => startsWith(b, [0x47, 0x49, 0x46, 0x38]),
  },
  { mime: "text/csv", extensions: ["csv"], matches: looksLikeText },
  { mime: "text/plain", extensions: ["txt"], matches: looksLikeText },
  {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extensions: ["xlsx"],
    matches: (b) => ZIP_SIGNATURES.some((s) => startsWith(b, s)),
  },
  {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extensions: ["docx"],
    matches: (b) => ZIP_SIGNATURES.some((s) => startsWith(b, s)),
  },
];

const BLOCKED_EXTENSIONS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "sh",
  "js",
  "mjs",
  "html",
  "htm",
  "svg",
  "php",
  "jar",
  "scr",
  "vbs",
  "ps1",
  "msi",
]);

export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120);
  return cleaned || "file";
}

export function fileExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  if (idx === -1) return "";
  return name.slice(idx + 1).toLowerCase();
}

export type FileValidationResult =
  | { ok: true; mimeType: string; safeName: string }
  | { ok: false; reason: string; safeName: string };

export function validateUpload(input: {
  fileName: string;
  declaredType: string;
  bytes: Buffer;
}): FileValidationResult {
  const safeName = sanitizeFileName(input.fileName);
  const ext = fileExtension(safeName);
  if (input.bytes.length === 0) return { ok: false, reason: "The file is empty.", safeName };
  if (input.bytes.length > MAX_DOCUMENT_BYTES) {
    return { ok: false, reason: "The file is larger than 15 MB.", safeName };
  }
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    return { ok: false, reason: "This file extension is not allowed.", safeName };
  }
  // Double extensions such as invoice.pdf.exe are rejected above; also reject hidden executable segments.
  const segments = safeName.toLowerCase().split(".").slice(1);
  if (segments.some((s) => BLOCKED_EXTENSIONS.has(s))) {
    return { ok: false, reason: "The file name contains a blocked extension.", safeName };
  }
  const byExtension = ALLOWED_TYPES.find((t) => t.extensions.includes(ext));
  if (!byExtension) return { ok: false, reason: "This file type is not supported.", safeName };

  const declared = input.declaredType.split(";")[0]?.trim().toLowerCase() ?? "";
  const declaredMatches =
    !declared ||
    declared === "application/octet-stream" ||
    declared === byExtension.mime ||
    (byExtension.mime === "text/csv" && ["application/csv", "application/vnd.ms-excel", "text/plain"].includes(declared));
  if (!declaredMatches) {
    return { ok: false, reason: "The declared file type does not match the file extension.", safeName };
  }
  if (!byExtension.matches(input.bytes)) {
    return { ok: false, reason: "The file contents do not match the file type.", safeName };
  }
  return { ok: true, mimeType: byExtension.mime, safeName };
}
