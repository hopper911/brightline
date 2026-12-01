/**
 * Journal publish standards — posts must pass before status can be PUBLISHED
 * and before they appear on the public /blog index.
 */
import { isVideoMediaKey } from "@/lib/portfolio-web-full";
import { extractPublicMediaKey } from "@/lib/r2-key";
import { blogStoryContentLength, type BlogPost } from "@/lib/blog-post-model";

export type BlogPublishCheckId =
  | "title"
  | "excerpt"
  | "body"
  | "cover"
  | "coverNotVideo"
  | "slug";

export type BlogPublishCheck = {
  id: BlogPublishCheckId;
  label: string;
  ok: boolean;
  detail?: string;
};

export type BlogPublishStandardsResult = {
  ok: boolean;
  checks: BlogPublishCheck[];
  errors: string[];
};

/** True when a stored cover ref looks like a usable public image (not empty, not video). */
export function isUsableBlogCoverImage(coverImageUrl: string | null | undefined): boolean {
  const raw = coverImageUrl?.trim() || "";
  if (!raw) return false;
  if (isVideoMediaKey(raw)) return false;
  if (/myportfolio\.com/i.test(raw)) return false;
  // Absolute http(s), same-origin media route, or extractable R2 object key
  if (/^https?:\/\//i.test(raw)) return true;
  if (raw.startsWith("/api/media/public")) return true;
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    // Local public path (rare) — allow non-empty image-like paths
    return /\.(webp|jpe?g|png|gif|avif)(\?|#|$)/i.test(raw);
  }
  const key = extractPublicMediaKey(raw) || raw.replace(/^\/+/, "");
  if (!key || key.includes("..")) return false;
  if (isVideoMediaKey(key)) return false;
  return /\.(webp|jpe?g|png|gif|avif)$/i.test(key) || key.includes("/");
}

export function evaluateBlogPublishStandards(
  post: Pick<
    BlogPost,
    | "title"
    | "excerpt"
    | "body"
    | "coverImageUrl"
    | "slug"
    | "status"
    | "format"
    | "editorialSections"
  >
): BlogPublishStandardsResult {
  const title = post.title?.trim() || "";
  const excerpt = post.excerpt?.trim() || "";
  const storyLen = blogStoryContentLength({
    body: post.body ?? "",
    editorialSections: post.editorialSections ?? [],
  });
  const slug = post.slug?.trim() || "";
  const cover = post.coverImageUrl?.trim() || "";

  const checks: BlogPublishCheck[] = [
    {
      id: "title",
      label: "Title",
      ok: title.length >= 3,
      detail: title.length >= 3 ? undefined : "Add a clear title (3+ characters).",
    },
    {
      id: "slug",
      label: "Slug",
      ok: /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug),
      detail: /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
        ? undefined
        : "Slug must be lowercase letters, numbers, and hyphens.",
    },
    {
      id: "excerpt",
      label: "Excerpt",
      ok: excerpt.length >= 24,
      detail: excerpt.length >= 24 ? undefined : "Write a short excerpt (24+ characters).",
    },
    {
      id: "body",
      label: "Body",
      ok: storyLen >= 40,
      detail:
        storyLen >= 40
          ? undefined
          : "Add body copy or fill editorial sections (40+ characters).",
    },
    {
      id: "cover",
      label: "Cover image",
      ok: Boolean(cover),
      detail: cover ? undefined : "Set a cover image before publishing.",
    },
    {
      id: "coverNotVideo",
      label: "Cover is an image",
      ok: !cover || isUsableBlogCoverImage(cover),
      detail:
        cover && !isUsableBlogCoverImage(cover)
          ? "Cover must be an image (WebP/JPEG/PNG) — not video or an empty URL."
          : undefined,
    },
  ];

  const errors = checks.filter((c) => !c.ok).map((c) => c.detail || c.label);
  return { ok: errors.length === 0, checks, errors };
}

/** Public /blog index: published + journal + meets cover/image standards. */
export function meetsPublicJournalIndexStandards(
  post: Pick<BlogPost, "status" | "showInJournal" | "format" | "coverImageUrl" | "title" | "slug">
): boolean {
  if (post.status !== "PUBLISHED") return false;
  if (post.showInJournal === false) return false;
  if (post.format === "travel") return false;
  if (!post.title?.trim() || !post.slug?.trim()) return false;
  return isUsableBlogCoverImage(post.coverImageUrl);
}

/** Public /travel index: published travel posts need a usable cover too. */
export function meetsPublicTravelIndexStandards(
  post: Pick<BlogPost, "status" | "showInTravel" | "format" | "coverImageUrl" | "title" | "slug">
): boolean {
  if (post.status !== "PUBLISHED") return false;
  if (post.showInTravel === false) return false;
  if (post.format !== "travel") return false;
  if (!post.title?.trim() || !post.slug?.trim()) return false;
  return isUsableBlogCoverImage(post.coverImageUrl);
}
