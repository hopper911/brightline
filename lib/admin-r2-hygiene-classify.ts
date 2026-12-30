/**
 * Safe hygiene classifier — protected / pair-of-live / auto-quarantine / review.
 * Pure functions; no I/O.
 */

import {
  duplicateStem,
  isTrashKey,
  normalizeEtag,
  R2_TRASH_PREFIX,
} from "@/lib/admin-r2-hygiene";

export const TINY_CORRUPT_BYTES = 1024;

export const HYGIENE_CLASSES = [
  "protected",
  "pair_of_live",
  "etag_extra_safe",
  "tiny_corrupt_safe",
  "stem_extra_review",
  "true_orphan_review",
  "reorg_candidate",
] as const;

export type HygieneClass = (typeof HYGIENE_CLASSES)[number];

export type ClassifiableMedia = {
  key: string;
  size: number;
  etag?: string | null;
  /** Exact registry / CMS hit */
  referenced: boolean;
  /** Existing reorg proposal (not blocked) */
  hasProposedMove?: boolean;
  moveBlocked?: boolean;
};

export type HygieneClassification = {
  key: string;
  class: HygieneClass;
  reason: string;
  pairKey: string | null;
  linkedLiveKey: string | null;
};

export type HygieneClassifyCounts = Record<HygieneClass, number> & {
  actionableOrphans: number;
  autoQuarantine: number;
};

export const AUTO_QUARANTINE_CLASSES: readonly HygieneClass[] = [
  "etag_extra_safe",
  "tiny_corrupt_safe",
] as const;

export const ACTIONABLE_ORPHAN_CLASSES: readonly HygieneClass[] = [
  "stem_extra_review",
  "true_orphan_review",
] as const;

function cleanKey(key: string): string {
  return key.trim().replace(/^\/+/, "");
}

function fileNameFromKey(key: string): string {
  const clean = cleanKey(key);
  const parts = clean.split("/");
  return parts[parts.length - 1] || clean;
}

/** Full/thumb, video/poster, and /full/↔/thumb/ siblings. */
export function qualityPairKey(key: string): string | null {
  const clean = cleanKey(key);
  if (clean.includes("web_full")) return clean.replace(/web_full/g, "web_thumb");
  if (clean.includes("web_thumb")) return clean.replace(/web_thumb/g, "web_full");
  if (clean.includes("/full/")) return clean.replace(/\/full\//g, "/thumb/");
  if (clean.includes("/thumb/")) return clean.replace(/\/thumb\//g, "/full/");
  if (/\/web_video\/.+\.mp4$/i.test(clean)) {
    return clean.replace(/\.mp4$/i, "-poster.webp");
  }
  if (/\/web_video\/.+-poster\.webp$/i.test(clean)) {
    return clean.replace(/-poster\.webp$/i, ".mp4");
  }
  if (/\/web_video\/.+-poster\.png$/i.test(clean)) {
    return clean.replace(/-poster\.png$/i, ".mp4");
  }
  return null;
}

const BG_TIERS = ["full", "web", "posters"] as const;

/** Sibling keys on the site/backgrounds/{full,web,posters}/ ladder. */
export function backgroundPairKeys(key: string): string[] {
  const clean = cleanKey(key);
  const match = clean.match(/^site\/backgrounds\/(full|web|posters)\/(.+)$/i);
  if (!match) return [];
  const [, tier, rest] = match;
  const out: string[] = [];
  for (const t of BG_TIERS) {
    if (t === tier?.toLowerCase()) continue;
    out.push(`site/backgrounds/${t}/${rest}`);
  }
  return out;
}

/** All pair/sibling candidates that should keep an unreferenced key from counting as orphan. */
export function allPairCandidates(key: string): string[] {
  const out: string[] = [];
  const q = qualityPairKey(key);
  if (q) out.push(q);
  out.push(...backgroundPairKeys(key));
  return [...new Set(out)];
}

function isReportKey(key: string): boolean {
  const clean = cleanKey(key).toLowerCase();
  return clean.startsWith(`${R2_TRASH_PREFIX}reports/`);
}

/**
 * Classify one object given the full referenced set, object key set (for pair presence),
 * and etag → live keys map (etags that belong to at least one referenced object).
 */
export function classifyMediaItem(
  item: ClassifiableMedia,
  options: {
    referenced: Set<string>;
    keySet: Set<string>;
    /** ETags that appear on at least one referenced object */
    liveEtags: Set<string>;
    /** Stem → set of referenced keys with that stem */
    liveStems: Map<string, Set<string>>;
    dismissed?: Set<string>;
  }
): HygieneClassification {
  const key = cleanKey(item.key);
  const pairCandidates = allPairCandidates(key);
  const primaryPair = qualityPairKey(key) ?? pairCandidates[0] ?? null;

  if (isTrashKey(key) || isReportKey(key)) {
    return {
      key,
      class: "protected",
      reason: "Already in trash / hygiene reports.",
      pairKey: primaryPair,
      linkedLiveKey: null,
    };
  }

  if (options.dismissed?.has(key)) {
    return {
      key,
      class: "protected",
      reason: "Dismissed in prior hygiene review.",
      pairKey: primaryPair,
      linkedLiveKey: null,
    };
  }

  if (item.referenced || options.referenced.has(key)) {
    return {
      key,
      class: "protected",
      reason: "Referenced in CMS or Brightline database.",
      pairKey: primaryPair,
      linkedLiveKey: key,
    };
  }

  for (const pair of pairCandidates) {
    if (options.referenced.has(pair)) {
      return {
        key,
        class: "pair_of_live",
        reason: `Sibling of live key ${pair}.`,
        pairKey: pair,
        linkedLiveKey: pair,
      };
    }
  }

  const etag = normalizeEtag(item.etag);
  if (etag && options.liveEtags.has(etag)) {
    return {
      key,
      class: "etag_extra_safe",
      reason: "Same bytes as a live referenced object; this copy is unreferenced.",
      pairKey: primaryPair,
      linkedLiveKey: null,
    };
  }

  if (
    Number.isFinite(item.size) &&
    item.size > 0 &&
    item.size < TINY_CORRUPT_BYTES &&
    /\.(jpe?g|png|webp|gif|avif|mp4|webm|mov|m4v)$/i.test(key)
  ) {
    return {
      key,
      class: "tiny_corrupt_safe",
      reason: `Tiny/corrupt media (${item.size} B), unreferenced.`,
      pairKey: primaryPair,
      linkedLiveKey: null,
    };
  }

  // Reorg candidates that are still unreferenced — surface as reorg when proposed
  if (item.hasProposedMove && !item.moveBlocked) {
    return {
      key,
      class: "reorg_candidate",
      reason: "Has a proposed reorg move (review-gated).",
      pairKey: primaryPair,
      linkedLiveKey: null,
    };
  }

  const stem = duplicateStem(fileNameFromKey(key));
  const liveWithStem = stem ? options.liveStems.get(stem) : undefined;
  if (liveWithStem && liveWithStem.size > 0) {
    // Exclude if the only live stem match is our quality pair (already handled) —
    // remaining means a same-name copy in another folder.
    const nonPairLive = [...liveWithStem].filter((liveKey) => {
      const pairs = allPairCandidates(key);
      return !pairs.includes(liveKey);
    });
    if (nonPairLive.length > 0) {
      return {
        key,
        class: "stem_extra_review",
        reason: `Same filename stem as live key ${nonPairLive[0]}.`,
        pairKey: primaryPair,
        linkedLiveKey: nonPairLive[0] ?? null,
      };
    }
  }

  return {
    key,
    class: "true_orphan_review",
    reason: "Unreferenced with no live pair, stem, or ETag link.",
    pairKey: primaryPair,
    linkedLiveKey: null,
  };
}

export function emptyHygieneCounts(): HygieneClassifyCounts {
  return {
    protected: 0,
    pair_of_live: 0,
    etag_extra_safe: 0,
    tiny_corrupt_safe: 0,
    stem_extra_review: 0,
    true_orphan_review: 0,
    reorg_candidate: 0,
    actionableOrphans: 0,
    autoQuarantine: 0,
  };
}

export function classifyMediaBatch(
  items: ClassifiableMedia[],
  options?: { dismissed?: Set<string> }
): {
  classifications: HygieneClassification[];
  counts: HygieneClassifyCounts;
  byKey: Map<string, HygieneClassification>;
} {
  const referenced = new Set<string>();
  const keySet = new Set<string>();
  const liveEtags = new Set<string>();
  const liveStems = new Map<string, Set<string>>();

  for (const item of items) {
    const key = cleanKey(item.key);
    keySet.add(key);
    if (item.referenced) {
      referenced.add(key);
      const etag = normalizeEtag(item.etag);
      if (etag) liveEtags.add(etag);
      const stem = duplicateStem(fileNameFromKey(key));
      if (stem) {
        const set = liveStems.get(stem) ?? new Set();
        set.add(key);
        liveStems.set(stem, set);
      }
    }
  }

  const classifications: HygieneClassification[] = [];
  const byKey = new Map<string, HygieneClassification>();
  const counts = emptyHygieneCounts();

  for (const item of items) {
    const c = classifyMediaItem(
      { ...item, key: cleanKey(item.key) },
      {
        referenced,
        keySet,
        liveEtags,
        liveStems,
        dismissed: options?.dismissed,
      }
    );
    classifications.push(c);
    byKey.set(c.key, c);
    counts[c.class] += 1;
  }

  counts.actionableOrphans =
    counts.stem_extra_review + counts.true_orphan_review;
  counts.autoQuarantine = counts.etag_extra_safe + counts.tiny_corrupt_safe;

  return { classifications, counts, byKey };
}

export function isAutoQuarantineClass(c: HygieneClass): boolean {
  return (AUTO_QUARANTINE_CLASSES as readonly string[]).includes(c);
}

export function isActionableOrphanClass(c: HygieneClass): boolean {
  return (ACTIONABLE_ORPHAN_CLASSES as readonly string[]).includes(c);
}
