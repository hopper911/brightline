/**
 * One-time import from Adobe Portfolio into BRIGHTLINE Journal drafts.
 *
 * Usage (from brightline/):
 *   npx tsx scripts/import-myportfolio-journal.ts
 *
 * Optional:
 *   DRY_RUN=1 npx tsx scripts/import-myportfolio-journal.ts
 */
import { randomUUID } from "node:crypto";

import fs from "node:fs";
import path from "node:path";

import "./load-cli-env";
import { blankBlogPost, getBlogPosts, saveBlogPosts, type BlogGalleryImage, type BlogPost } from "@/lib/blog-posts";
import { normalizeImportedBlogBody } from "@/lib/blog-imported";
import { encodePortfolioWebpPair } from "@/lib/image-port/encode-webp";
import { getPublicR2Url } from "@/lib/r2";
import { getR2VaultCredentials } from "@/lib/r2-vaults";
import { putObjectBuffer } from "@/lib/storage-r2";

type SourcePage = {
  slug: string;
  url: string;
  title: string;
  tags: string[];
  year: string;
};

const SOURCES: SourcePage[] = [
  {
    slug: "waldo-ux-ui-case-study",
    url: "https://kiri1.myportfolio.com/uxui-case-study",
    title: "Waldo App: UX/UI Case Study",
    tags: ["UX", "Case study"],
    year: "2023",
  },
  {
    slug: "eshave-ux-ui-case-study",
    url: "https://kiri1.myportfolio.com/uxui",
    title: "eShave: UX/UI Case Study",
    tags: ["UX", "Case study"],
    year: "2023",
  },
  {
    slug: "about-kiril-mironyuk",
    url: "https://kiri1.myportfolio.com/about",
    title: "About",
    tags: ["Studio"],
    year: "2023",
  },
  {
    slug: "photo-retouching",
    url: "https://kiri1.myportfolio.com/photo-retouching",
    title: "Photo Retouching",
    tags: ["Retouching"],
    year: "2023",
  },
  {
    slug: "graphic-design",
    url: "https://kiri1.myportfolio.com/graphic-design-1",
    title: "Graphic Design",
    tags: ["Design"],
    year: "2023",
  },
  {
    slug: "food-photography",
    url: "https://kiri1.myportfolio.com/food",
    title: "Food Photography",
    tags: ["Food", "Photography"],
    year: "2024",
  },
  {
    slug: "photography",
    url: "https://kiri1.myportfolio.com/photography",
    title: "Photography",
    tags: ["Photography"],
    year: "2023",
  },
  {
    slug: "erny",
    url: "https://kiri1.myportfolio.com/edward-roth-gallery",
    title: "ERNY",
    tags: ["ERNY"],
    year: "2023",
  },
];

const DRY_RUN = process.env.DRY_RUN === "1";
const FORCE = process.env.FORCE === "1";
const TEXT_ONLY = process.env.TEXT_ONLY === "1";
/** Prefer failing over Adobe hotlinks — journal media must live on R2. */
const HOTLINK_FALLBACK = process.env.HOTLINK_FALLBACK === "1";
/** Optional: load/save SiteSetting posts from JSON when local DB is unreachable. */
const EXISTING_JSON = process.env.EXISTING_JSON?.trim() || "";
const OUT_JSON = process.env.OUT_JSON?.trim() || "";
const SKIP_DB_SAVE = process.env.SKIP_DB_SAVE === "1" || Boolean(OUT_JSON);
const imageCache = new Map<string, string>();

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\u00a0/g, " ");
}

function stripTags(html: string) {
  return decodeHtml(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim()
  );
}

const RICH_TEXT_MARKER = '<div class="rich-text js-text-editable module-text">';

function extractRichTextInnerBlocks(html: string): string[] {
  const blocks: string[] = [];
  let searchFrom = 0;

  while (searchFrom < html.length) {
    const start = html.indexOf(RICH_TEXT_MARKER, searchFrom);
    if (start === -1) break;

    let pos = start + RICH_TEXT_MARKER.length;
    let depth = 1;

    while (pos < html.length && depth > 0) {
      const nextOpen = html.indexOf("<div", pos);
      const nextClose = html.indexOf("</div>", pos);
      if (nextClose === -1) break;

      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth += 1;
        pos = nextOpen + 4;
      } else {
        depth -= 1;
        pos = nextClose + 6;
      }
    }

    const inner = html.slice(start + RICH_TEXT_MARKER.length, pos - 6);
    if (inner.trim()) blocks.push(inner);
    searchFrom = pos;
  }

  return blocks;
}

function richTextInnerToPlain(innerHtml: string) {
  const parts: string[] = [];
  const chunkPattern = /<div\b([^>]*)>([\s\S]*?)<\/div>/gi;

  for (const match of innerHtml.matchAll(chunkPattern)) {
    const attrs = match[1] ?? "";
    const content = match[2] ?? "";
    const isTitle = /\bclass="[^"]*\btitle\b/i.test(attrs) || /text-transform:\s*uppercase/i.test(attrs);
    const text = stripTags(content);
    if (!text) continue;
    parts.push(isTitle ? `\n\n${text.toUpperCase()}\n\n` : text);
  }

  const remainder = innerHtml.replace(chunkPattern, " ").trim();
  const trailing = stripTags(remainder);
  if (trailing) parts.push(trailing);

  return parts
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBody(html: string) {
  return extractRichTextInnerBlocks(html)
    .map(richTextInnerToPlain)
    .filter(Boolean)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractMeta(html: string, property: string) {
  const match = html.match(
    new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`, "i")
  );
  return match?.[1]?.trim() ?? "";
}

function extractTitle(html: string, fallback: string) {
  const h1 = html.match(/<h1[^>]*class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1?.[1]) {
    const cleaned = stripTags(h1[1]);
    if (cleaned) return cleaned;
  }
  const og = extractMeta(html, "og:title");
  if (og) return og.replace(/^kiril mironyuk\s*-\s*/i, "").trim();
  return fallback;
}

function extractDescription(html: string) {
  const desc = html.match(/<p[^>]*class="[^"]*description[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
  if (desc?.[1]) return stripTags(desc[1]);
  return extractMeta(html, "og:description");
}

function normalizePortfolioImageUrl(raw: string) {
  const url = raw.trim();
  if (!url || !url.includes("cdn.myportfolio.com")) return "";
  if (url.includes("data:image")) return "";
  if (/_carw_|_car_4x3/i.test(url)) return "";

  // Keep the exact CDN URL (including size-specific `h=` hash). Rewriting
  // `_rw_600` → `_rw_1920` while reusing the same hash causes Adobe 403s.
  const [pathPart, queryPart] = url.split("?");
  const hash = queryPart?.match(/(?:^|&)h=([^&]+)/)?.[1];
  const suffix = hash ? `?h=${hash}` : "";
  const withoutQuery = pathPart ?? url;
  if (!/\.(jpg|jpeg|png|webp)$/i.test(withoutQuery)) return "";
  return `${withoutQuery}${suffix}`;
}

function imageBaseKey(url: string) {
  const path = url.split("?")[0] ?? url;
  return path.replace(/_rw_\d+\.(jpg|jpeg|png|webp)$/i, ".$1");
}

function scoreImageUrl(url: string) {
  if (url.includes("_rw_1920")) return 100;
  if (url.includes("_rw_1200")) return 80;
  if (url.includes("_rw_600")) return 60;
  if (/\.jpg$/i.test(url)) return 40;
  return 10;
}

function extractImageUrls(html: string) {
  const candidates = new Set<string>();

  for (const match of html.matchAll(/data-src="(https:\/\/cdn\.myportfolio\.com\/[^"]+)"/gi)) {
    const normalized = normalizePortfolioImageUrl(match[1] ?? "");
    if (normalized) candidates.add(normalized);
  }
  for (const match of html.matchAll(/data-srcset="([^"]+)"/gi)) {
    const srcset = match[1] ?? "";
    for (const part of srcset.split(",")) {
      const url = part.trim().split(/\s+/)[0];
      const normalized = normalizePortfolioImageUrl(url ?? "");
      if (normalized) candidates.add(normalized);
    }
  }
  for (const match of html.matchAll(/data-src="(https:\/\/cdn\.myportfolio\.com\/[^"]+\.jpg[^"]*)"/gi)) {
    const normalized = normalizePortfolioImageUrl(match[1] ?? "");
    if (normalized) candidates.add(normalized);
  }

  const og = extractMeta(html, "og:image");
  const ogNormalized = normalizePortfolioImageUrl(og.replace(/_car[^/]*\.jpg/i, ".jpg"));
  if (ogNormalized) candidates.add(ogNormalized);

  const byBase = new Map<string, string>();
  for (const url of candidates) {
    const base = imageBaseKey(url);
    const current = byBase.get(base);
    if (!current || scoreImageUrl(url) > scoreImageUrl(current)) {
      byBase.set(base, url);
    }
  }

  return [...byBase.values()].sort((a, b) => scoreImageUrl(b) - scoreImageUrl(a));
}

function excerptFromBody(body: string, title: string) {
  const source = body || title;
  if (source.length <= 160) return source;
  return `${source.slice(0, 157).trim()}…`;
}

function absolutePublicMediaUrl(key: string): string {
  const clean = key.replace(/^\/+/, "");
  try {
    const { publicUrl } = getR2VaultCredentials("brightline");
    const base = (
      process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
      process.env.R2_PUBLIC_URL ||
      publicUrl ||
      ""
    ).replace(/\/$/, "");
    if (base) return `${base}/${clean}`;
  } catch {
    // fall through
  }
  return getPublicR2Url(clean);
}

function portfolioDownloadCandidates(sourceUrl: string): string[] {
  // Prefer the exact scraped URL first; only fall back to the unhashed path.
  const [pathPart] = sourceUrl.split("?");
  const out = [sourceUrl];
  if (pathPart && pathPart !== sourceUrl) out.push(pathPart);
  return out;
}

async function fetchImageOnce(url: string, referer: string) {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Referer: referer,
      Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Cache-Control": "no-cache",
    },
  });
  if (!res.ok) {
    const err = new Error(`Failed to download ${url} (${res.status})`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return Buffer.from(await res.arrayBuffer());
}

async function downloadImage(sourceUrl: string, referer: string) {
  const candidates = portfolioDownloadCandidates(sourceUrl);
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    for (const url of candidates) {
      try {
        return await fetchImageOnce(url, referer);
      } catch (err) {
        lastError = err;
        const status = (err as Error & { status?: number }).status;
        if (status === 403 || status === 429) {
          await new Promise((resolve) => setTimeout(resolve, 400 + attempt * 600));
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to download ${sourceUrl}`);
}

/**
 * Encode to Brightline web standards (WebP full ≤2400 + thumb ≤800) and store under
 * journal/import/{slug}/NN.webp (+ NN-thumb.webp). Returns the public media ref for the full image.
 */
async function uploadImage(
  sourceUrl: string,
  fullKey: string,
  thumbKey: string,
  referer: string
) {
  if (imageCache.has(sourceUrl)) return imageCache.get(sourceUrl)!;
  if (DRY_RUN) {
    const dry = absolutePublicMediaUrl(fullKey);
    imageCache.set(sourceUrl, dry);
    return dry;
  }

  const buf = await downloadImage(sourceUrl, referer);
  const encoded = await encodePortfolioWebpPair(buf);
  await putObjectBuffer({
    key: fullKey,
    body: encoded.full,
    contentType: "image/webp",
    access: "public-read",
  });
  await putObjectBuffer({
    key: thumbKey,
    body: encoded.thumb,
    contentType: "image/webp",
    access: "public-read",
  });
  const publicUrl = absolutePublicMediaUrl(fullKey);
  imageCache.set(sourceUrl, publicUrl);
  return publicUrl;
}

async function importPage(source: SourcePage, existing?: BlogPost): Promise<BlogPost | null> {
  console.log(`\n→ ${source.title} (${source.url})`);
  const res = await fetch(source.url, {
    headers: { "User-Agent": "BRIGHTLINE-Journal-Import/1.0" },
  });
  if (!res.ok) throw new Error(`Failed to fetch ${source.url} (${res.status})`);
  const html = await res.text();

  const title = extractTitle(html, source.title);
  const description = extractDescription(html);
  const body = extractBody(html);

  console.log(`  body chars: ${body.length}`);

  if (TEXT_ONLY && existing) {
    return {
      ...existing,
      title,
      excerpt: description || excerptFromBody(body, title),
      body,
      seoTitle: `${title} · BRIGHTLINE Photography`,
      seoDescription: description || excerptFromBody(body, title),
      updatedAt: new Date().toISOString(),
    };
  }

  const imageUrls = extractImageUrls(html);
  console.log(`  images found: ${imageUrls.length}`);

  const uploadedUrls: string[] = [];
  for (let i = 0; i < imageUrls.length; i += 1) {
    const sourceUrl = imageUrls[i]!;
    const stem = String(i + 1).padStart(2, "0");
    const fullKey = `journal/import/${source.slug}/${stem}.webp`;
    const thumbKey = `journal/import/${source.slug}/${stem}-thumb.webp`;
    try {
      const publicUrl = await uploadImage(sourceUrl, fullKey, thumbKey, source.url);
      uploadedUrls.push(publicUrl);
      console.log(`  uploaded ${i + 1}/${imageUrls.length} → ${fullKey}`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    } catch (err) {
      console.warn(`  skip image ${i + 1}: ${err instanceof Error ? err.message : err}`);
      if (HOTLINK_FALLBACK) {
        uploadedUrls.push(sourceUrl);
        console.warn(`  using hotlink fallback for image ${i + 1}`);
      }
    }
  }

  const coverImageUrl = uploadedUrls[0] ?? "";
  const galleryImages: BlogGalleryImage[] = uploadedUrls.slice(1).map((url, index) => ({
    id: randomUUID(),
    url,
    alt: `${title} image ${index + 2}`,
  }));

  const now = new Date().toISOString();
  const post = blankBlogPost(title);
  return {
    ...post,
    slug: source.slug,
    title,
    excerpt: description || excerptFromBody(body, title),
    body: normalizeImportedBlogBody(body),
    coverImageUrl,
    coverImageAlt: title,
    galleryImages,
    author: "BRIGHTLINE",
    tags: source.tags,
    seoTitle: `${title} · BRIGHTLINE Photography`,
    seoDescription: description || excerptFromBody(body, title),
    status: "DRAFT",
    publishedAt: `${source.year}-01-01T12:00:00.000Z`,
    createdAt: now,
    updatedAt: now,
  };
}

function loadExistingPostsFromJson(filePath: string): BlogPost[] {
  const abs = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  const raw = JSON.parse(fs.readFileSync(abs, "utf8")) as unknown;
  if (!Array.isArray(raw)) throw new Error(`EXISTING_JSON must be a BlogPost array: ${abs}`);
  return raw as BlogPost[];
}

function isManagedImportSlug(slug: string) {
  if (SOURCES.some((s) => s.slug === slug)) return true;
  // Prior broken slug from an earlier import (missing hyphen in ux-ui).
  return slug === "eshave-uxui-case-study";
}

async function persistPosts(posts: BlogPost[], importedCount: number) {
  if (OUT_JSON) {
    const abs = path.isAbsolute(OUT_JSON) ? OUT_JSON : path.join(process.cwd(), OUT_JSON);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, JSON.stringify(posts, null, 2));
    console.log(`\nWrote ${importedCount} imported draft(s) into ${abs} (${posts.length} total posts).`);
  }
  if (SKIP_DB_SAVE) {
    console.log("Skipped DB save (SKIP_DB_SAVE/OUT_JSON). Apply OUT_JSON to blog_posts:v1 next.");
    return;
  }
  await saveBlogPosts(posts);
  console.log(`\nSaved ${importedCount} draft post(s) to blog_posts:v1.`);
  console.log("Review at /admin/blog, publish when ready, then enable Blog in Website pages → Navigation.");
}

async function main() {
  const existing = EXISTING_JSON ? loadExistingPostsFromJson(EXISTING_JSON) : await getBlogPosts();
  if (EXISTING_JSON) {
    console.log(`Loaded ${existing.length} existing post(s) from ${EXISTING_JSON}`);
  }

  if (TEXT_ONLY) {
    const updated = [...existing];
    let repaired = 0;
    for (const source of SOURCES) {
      const index = updated.findIndex((post) => post.slug === source.slug);
      if (index < 0) {
        console.log(`\n→ skip ${source.slug} (not in database)`);
        continue;
      }
      const post = await importPage(source, updated[index]);
      if (post) {
        updated[index] = post;
        repaired += 1;
      }
    }
    if (repaired === 0) {
      console.log("\nNo posts updated.");
      return;
    }
    if (DRY_RUN) {
      console.log(`\nDRY_RUN: would repair text on ${repaired} post(s).`);
      return;
    }
    await persistPosts(updated, repaired);
    return;
  }

  const keptPosts = FORCE
    ? existing.filter((post) => !isManagedImportSlug(post.slug))
    : existing;
  const existingSlugs = new Set(
    FORCE ? keptPosts.map((p) => p.slug) : existing.map((p) => p.slug)
  );
  const imported: BlogPost[] = [];

  for (const source of SOURCES) {
    if (existingSlugs.has(source.slug)) {
      console.log(`\n→ skip ${source.slug} (already exists)`);
      continue;
    }
    const post = await importPage(source);
    if (post) imported.push(post);
  }

  if (imported.length === 0) {
    console.log("\nNo new posts to import.");
    return;
  }

  if (DRY_RUN) {
    console.log(`\nDRY_RUN: would save ${imported.length} draft post(s).`);
    return;
  }

  const merged = [...imported, ...keptPosts];
  await persistPosts(merged, imported.length);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
