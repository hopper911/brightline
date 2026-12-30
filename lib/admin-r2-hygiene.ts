export const HEAVY_IMAGE_BYTES = 1.5 * 1024 * 1024;
export const HEAVY_VIDEO_BYTES = 15 * 1024 * 1024;
export const HEAVY_ANY_BYTES = 8 * 1024 * 1024;

export const R2_TRASH_PREFIX = "_trash/";

function fileNameFromKey(key: string): string {
  const clean = key.trim().replace(/^\/+/, "");
  const parts = clean.split("/");
  return parts[parts.length - 1] || clean;
}

function detectKind(key: string): "image" | "video" | "other" {
  const lower = key.toLowerCase();
  if (/\.(jpe?g|png|webp|gif|avif|heic|tiff?)$/i.test(lower)) return "image";
  if (/\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(lower)) return "video";
  return "other";
}

function pairKeyCandidate(key: string): string | null {
  if (key.includes("web_full")) return key.replace(/web_full/g, "web_thumb");
  if (key.includes("web_thumb")) return key.replace(/web_thumb/g, "web_full");
  if (key.includes("/full/")) return key.replace(/\/full\//g, "/thumb/");
  if (key.includes("/thumb/")) return key.replace(/\/thumb\//g, "/full/");
  if (/\/web_video\/.+\.mp4$/i.test(key)) return key.replace(/\.mp4$/i, "-poster.webp");
  if (/\/web_video\/.+-poster\.webp$/i.test(key)) return key.replace(/-poster\.webp$/i, ".mp4");
  if (/\/web_video\/.+-poster\.png$/i.test(key)) return key.replace(/-poster\.png$/i, ".mp4");
  return null;
}

function backgroundPairKeysLocal(key: string): string[] {
  const match = key.match(/^site\/backgrounds\/(full|web|posters)\/(.+)$/i);
  if (!match) return [];
  const [, tier, rest] = match;
  const tiers = ["full", "web", "posters"] as const;
  return tiers
    .filter((t) => t !== tier?.toLowerCase())
    .map((t) => `site/backgrounds/${t}/${rest}`);
}

function pairCandidatesForAnnotate(key: string): string[] {
  const out: string[] = [];
  const q = pairKeyCandidate(key);
  if (q) out.push(q);
  out.push(...backgroundPairKeysLocal(key));
  return out;
}

export function duplicateStem(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/-thumb$/i, "")
    .replace(/^\d{2,}_/, "")
    .trim()
    .toLowerCase();
}

export function isHeavyObject(key: string, size: number): boolean {
  if (!Number.isFinite(size) || size <= 0) return false;
  const kind = detectKind(key);
  if (kind === "image") return size > HEAVY_IMAGE_BYTES;
  if (kind === "video") return size > HEAVY_VIDEO_BYTES;
  return size > HEAVY_ANY_BYTES;
}

export type HygieneObject = {
  key: string;
  size: number;
  etag?: string | null;
};

export type DuplicateGroup = {
  stem: string;
  keys: string[];
  sizes: number[];
};

export type EtagDuplicateGroup = {
  etag: string;
  keys: string[];
  sizes: number[];
};

/** Strip surrounding quotes from S3/R2 ETags. */
export function normalizeEtag(etag: string | null | undefined): string | null {
  if (!etag) return null;
  const clean = etag.trim().replace(/^"|"$/g, "");
  return clean || null;
}

/** Groups of 2+ objects that share a filename stem, excluding a lone full+thumb pair. */
export function groupDuplicateKeys(objects: HygieneObject[]): DuplicateGroup[] {
  const byStem = new Map<string, HygieneObject[]>();
  for (const o of objects) {
    const stem = duplicateStem(fileNameFromKey(o.key));
    if (!stem) continue;
    const list = byStem.get(stem) ?? [];
    list.push(o);
    byStem.set(stem, list);
  }

  const groups: DuplicateGroup[] = [];
  for (const [stem, list] of byStem) {
    if (list.length < 2) continue;
    if (list.length === 2) {
      const a = list[0]!.key;
      const b = list[1]!.key;
      if (pairKeyCandidate(a) === b || pairKeyCandidate(b) === a) continue;
    }
    groups.push({
      stem,
      keys: list.map((o) => o.key),
      sizes: list.map((o) => o.size),
    });
  }
  return groups.sort((a, b) => b.keys.length - a.keys.length);
}

/**
 * Same-bytes groups via ListObjects ETag (no body download).
 * Multipart uploads use composite ETags — identical multipart copies still match.
 */
export function groupDuplicateByEtag(objects: HygieneObject[]): EtagDuplicateGroup[] {
  const byEtag = new Map<string, HygieneObject[]>();
  for (const o of objects) {
    const etag = normalizeEtag(o.etag);
    if (!etag) continue;
    const list = byEtag.get(etag) ?? [];
    list.push(o);
    byEtag.set(etag, list);
  }

  const groups: EtagDuplicateGroup[] = [];
  for (const [etag, list] of byEtag) {
    if (list.length < 2) continue;
    if (list.length === 2) {
      const a = list[0]!.key;
      const b = list[1]!.key;
      if (pairKeyCandidate(a) === b || pairKeyCandidate(b) === a) continue;
    }
    groups.push({
      etag,
      keys: list.map((o) => o.key),
      sizes: list.map((o) => o.size),
    });
  }
  return groups.sort((a, b) => b.keys.length - a.keys.length);
}

export type HygieneAnnotation = {
  heavy: boolean;
  duplicateStem: string;
  duplicateInFolder: boolean;
  duplicateGroupSize: number;
  etag: string | null;
  etagDuplicate: boolean;
  etagDuplicateGroupSize: number;
  used: boolean;
  orphan: boolean;
  /** Unreferenced but sibling of a live key (full/thumb, poster, backgrounds). */
  pairOfLive: boolean;
};

/** Annotate a folder/page of listed objects with heavy / stem-dupe / etag-dupe / used flags. */
export function annotateHygieneFields(
  objects: HygieneObject[],
  referenced: Set<string>
): Map<string, HygieneAnnotation> {
  const stemGroups = groupDuplicateKeys(objects);
  const stemSize = new Map<string, number>();
  for (const g of stemGroups) {
    for (const key of g.keys) stemSize.set(key, g.keys.length);
  }

  const etagGroups = groupDuplicateByEtag(objects);
  const etagSize = new Map<string, number>();
  for (const g of etagGroups) {
    for (const key of g.keys) etagSize.set(key, g.keys.length);
  }

  const out = new Map<string, HygieneAnnotation>();
  for (const o of objects) {
    const used = referenced.has(o.key);
    const etag = normalizeEtag(o.etag);
    const duplicateGroupSize = stemSize.get(o.key) ?? 0;
    const etagDuplicateGroupSize = etagSize.get(o.key) ?? 0;
    const pairOfLive =
      !used && pairCandidatesForAnnotate(o.key).some((pair) => referenced.has(pair));
    out.set(o.key, {
      heavy: isHeavyObject(o.key, o.size),
      duplicateStem: duplicateStem(fileNameFromKey(o.key)),
      duplicateInFolder: duplicateGroupSize >= 2,
      duplicateGroupSize,
      etag,
      etagDuplicate: etagDuplicateGroupSize >= 2,
      etagDuplicateGroupSize,
      used,
      orphan: !used && !pairOfLive,
      pairOfLive,
    });
  }
  return out;
}

/** Destination key under `_trash/YYYY-MM-DD/<original-key>`. */
export function quarantineTargetKey(key: string, date = new Date()): string {
  const day = date.toISOString().slice(0, 10);
  let clean = key.trim().replace(/^\/+/, "");
  // Avoid nesting trash paths if already quarantined
  clean = clean.replace(new RegExp(`^${R2_TRASH_PREFIX}\\d{4}-\\d{2}-\\d{2}/`), "");
  return `${R2_TRASH_PREFIX}${day}/${clean}`;
}

export function isTrashKey(key: string): boolean {
  return key.trim().replace(/^\/+/, "").toLowerCase().startsWith(R2_TRASH_PREFIX);
}

export function looksLikeR2Key(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const clean = value.trim().replace(/^\/+/, "");
  if (!clean || clean.includes("..") || clean.includes("\0")) return false;
  if (/^(https?:|data:|blob:)/i.test(clean)) return false;
  return clean.includes("/") && !/\s/.test(clean);
}

/** Walk JSON / strings and collect values that look like R2 object keys. */
export function collectKeysFromUnknown(value: unknown, out: Set<string>, depth = 0): void {
  if (depth > 8 || value == null) return;
  if (looksLikeR2Key(value)) {
    out.add(value.trim().replace(/^\/+/, ""));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectKeysFromUnknown(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/key|storage|image|poster|cover|thumb|full|r2/i.test(k) && looksLikeR2Key(v)) {
        out.add(String(v).trim().replace(/^\/+/, ""));
      } else {
        collectKeysFromUnknown(v, out, depth + 1);
      }
    }
  }
}
