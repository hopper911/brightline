/**
 * Journal import media helpers — full/thumb pairs live at:
 *   journal/import/{slug}/NN.webp
 *   journal/import/{slug}/NN-thumb.webp
 */
import { extractPublicMediaKey } from "@/lib/r2-key";
import { getPublicR2Url, resolveStoredMediaUrl } from "@/lib/r2";

const JOURNAL_IMPORT_FULL_RE = /^(journal\/import\/.+\/\d{2})\.webp$/i;
const JOURNAL_IMPORT_THUMB_RE = /^(journal\/import\/.+\/\d{2})-thumb\.webp$/i;

function asObjectKey(keyOrUrl: string): string {
  const raw = keyOrUrl.trim();
  if (!raw) return "";
  return (extractPublicMediaKey(raw) || raw.replace(/^\/+/, "")).replace(/^\/+/, "");
}

/** Prefer ~800px journal import thumb for cards / grids. */
export function preferJournalImportThumbKey(keyOrUrl: string): string {
  const key = asObjectKey(keyOrUrl);
  if (!key) return keyOrUrl.trim();
  if (JOURNAL_IMPORT_THUMB_RE.test(key)) return key;
  const full = key.match(JOURNAL_IMPORT_FULL_RE);
  if (full) return `${full[1]}-thumb.webp`;
  return key;
}

/** Prefer full journal import image for article cover / lightbox. */
export function preferJournalImportFullKey(keyOrUrl: string): string {
  const key = asObjectKey(keyOrUrl);
  if (!key) return keyOrUrl.trim();
  if (JOURNAL_IMPORT_FULL_RE.test(key)) return key;
  const thumb = key.match(JOURNAL_IMPORT_THUMB_RE);
  if (thumb) return `${thumb[1]}.webp`;
  return key;
}

/** Canonical browser URL for journal article media (full tier when import pair). */
export function resolveJournalArticleMediaUrl(stored: string | null | undefined): string {
  if (!stored?.trim()) return "";
  const key = preferJournalImportFullKey(stored.trim());
  if (key.startsWith("journal/")) return getPublicR2Url(key);
  return resolveStoredMediaUrl(stored.trim()) || stored.trim();
}

/** Canonical browser URL for journal card / listing previews (thumb tier when import pair). */
export function resolveJournalCardMediaUrl(stored: string | null | undefined): string {
  if (!stored?.trim()) return "";
  const key = preferJournalImportThumbKey(stored.trim());
  if (key.startsWith("journal/")) return getPublicR2Url(key);
  return resolveStoredMediaUrl(stored.trim()) || stored.trim();
}

/**
 * Normalize stored journal media to same-origin `/api/media/public?key=…`
 * (full tier — never leave Adobe CDN or raw r2.dev hosts in SiteSetting).
 */
export function canonicalizeJournalMediaRef(stored: string | null | undefined): string {
  if (!stored?.trim()) return "";
  const raw = stored.trim();
  if (/myportfolio\.com/i.test(raw)) return "";
  const key = preferJournalImportFullKey(raw);
  if (key.startsWith("journal/")) return getPublicR2Url(key);
  const extracted = extractPublicMediaKey(raw);
  if (extracted) return getPublicR2Url(extracted);
  return resolveStoredMediaUrl(raw) || raw;
}
