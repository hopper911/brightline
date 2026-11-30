/**
 * Reformat imported myportfolio journal posts to BRIGHTLINE Journal editorial style.
 * Keeps posts DRAFT/private and canonicalizes media onto Brightline R2 public routes.
 *
 * Usage:
 *   npx tsx scripts/format-imported-journal.ts
 *   EXISTING_JSON=tmp/blog-posts-imported.json OUT_JSON=tmp/blog-posts-formatted.json npx tsx scripts/format-imported-journal.ts
 *
 * Optional:
 *   SLUG=food-photography …
 *   DRY_RUN=1 …
 */
import fs from "node:fs";
import path from "node:path";

import "./load-cli-env";
import { generateBlogPostAssist } from "@/lib/ai/generateBlogPostAssist";
import { IMPORTED_JOURNAL_SLUGS, normalizeImportedBlogBody } from "@/lib/blog-imported";
import { getBlogPosts, saveBlogPosts, type BlogPost } from "@/lib/blog-posts";
import { canonicalizeJournalMediaRef } from "@/lib/journal-media";

const DRY_RUN = process.env.DRY_RUN === "1";
const ONLY_SLUG = process.env.SLUG?.trim();
const EXISTING_JSON = process.env.EXISTING_JSON?.trim() || "";
const OUT_JSON = process.env.OUT_JSON?.trim() || "";
const SKIP_DB_SAVE = process.env.SKIP_DB_SAVE === "1" || Boolean(OUT_JSON);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadPostsFromJson(filePath: string): BlogPost[] {
  const abs = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  const raw = JSON.parse(fs.readFileSync(abs, "utf8")) as unknown;
  if (!Array.isArray(raw)) throw new Error(`JSON must be a BlogPost array: ${abs}`);
  return raw as BlogPost[];
}

function canonicalizePostMedia(post: BlogPost): BlogPost {
  const coverImageUrl = canonicalizeJournalMediaRef(post.coverImageUrl);
  const galleryImages = (post.galleryImages || [])
    .map((image) => ({
      ...image,
      url: canonicalizeJournalMediaRef(image.url),
    }))
    .filter((image) => Boolean(image.url));

  return {
    ...post,
    coverImageUrl,
    coverImageAlt: post.coverImageAlt || post.title,
    galleryImages,
    status: "DRAFT",
    showInJournal: true,
  };
}

async function formatPost(post: BlogPost): Promise<BlogPost> {
  const base = canonicalizePostMedia(post);
  const normalizedBody = normalizeImportedBlogBody(base.body);
  const seedBody =
    normalizedBody ||
    base.excerpt ||
    [
      `${base.title}.`,
      base.galleryImages.length
        ? `A curated gallery of ${base.galleryImages.length} images from the BRIGHTLINE archive.`
        : "",
      base.tags.length ? `Focus: ${base.tags.join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

  const result = await generateBlogPostAssist("format", {
    title: base.title,
    excerpt: base.excerpt,
    body: seedBody,
    tags: base.tags,
    seoTitle: base.seoTitle,
    seoDescription: base.seoDescription,
    galleryImageCount: base.galleryImages.length,
  });

  const excerpt = typeof result.excerpt === "string" ? result.excerpt : base.excerpt;
  const body = typeof result.body === "string" ? result.body : normalizedBody || seedBody;
  const seoTitle = typeof result.seoTitle === "string" ? result.seoTitle : base.seoTitle;
  const seoDescription =
    typeof result.seoDescription === "string" ? result.seoDescription : base.seoDescription;
  const tags = Array.isArray(result.tags) ? (result.tags as string[]) : base.tags;
  const title = typeof result.title === "string" && result.title.trim() ? result.title : base.title;

  const galleryImages = base.galleryImages.map((image, index) => ({
    ...image,
    alt: image.alt?.trim() || `${title} — ${String(index + 2).padStart(2, "0")}`,
  }));

  return {
    ...base,
    title,
    excerpt,
    body: normalizeImportedBlogBody(body),
    tags,
    seoTitle,
    seoDescription,
    coverImageAlt: base.coverImageAlt || title,
    galleryImages,
    status: "DRAFT",
    showInJournal: true,
    updatedAt: new Date().toISOString(),
  };
}

async function persist(posts: BlogPost[], changed: number) {
  if (OUT_JSON) {
    const abs = path.isAbsolute(OUT_JSON) ? OUT_JSON : path.join(process.cwd(), OUT_JSON);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, JSON.stringify(posts, null, 2));
    console.log(`Wrote ${changed} formatted draft(s) into ${abs} (${posts.length} total posts).`);
  }
  if (SKIP_DB_SAVE) {
    console.log("Skipped DB save (SKIP_DB_SAVE/OUT_JSON).");
    return;
  }
  await saveBlogPosts(posts);
  console.log(`Saved ${changed} formatted draft post(s) to blog_posts:v1.`);
}

async function main() {
  const posts = EXISTING_JSON ? loadPostsFromJson(EXISTING_JSON) : await getBlogPosts();
  if (EXISTING_JSON) console.log(`Loaded ${posts.length} post(s) from ${EXISTING_JSON}`);

  const targets = posts.filter((post) => {
    if (ONLY_SLUG) return post.slug === ONLY_SLUG;
    return IMPORTED_JOURNAL_SLUGS.includes(post.slug as (typeof IMPORTED_JOURNAL_SLUGS)[number]);
  });

  if (targets.length === 0) {
    console.log("No imported journal posts found to format.");
    return;
  }

  console.log(`Formatting ${targets.length} post(s)${DRY_RUN ? " (dry run)" : ""}…`);

  const updatedById = new Map<string, BlogPost>();
  for (const post of targets) {
    console.log(`→ ${post.slug}`);
    if (DRY_RUN) {
      console.log(
        `  body before: ${post.body.length} chars, gallery: ${post.galleryImages.length}, status: ${post.status}`
      );
      continue;
    }

    try {
      const next = await formatPost(post);
      updatedById.set(post.id, next);
      console.log(
        `  done — body: ${next.body.length} chars, gallery: ${next.galleryImages.length}, status: ${next.status}`
      );
      console.log(`  excerpt: ${next.excerpt.slice(0, 100)}${next.excerpt.length > 100 ? "…" : ""}`);
    } catch (err) {
      console.error(`  failed:`, err instanceof Error ? err.message : err);
      // Still canonicalize media + keep draft if AI fails
      updatedById.set(post.id, canonicalizePostMedia(post));
    }

    await sleep(1200);
  }

  if (DRY_RUN || updatedById.size === 0) return;

  const merged = posts.map((post) => updatedById.get(post.id) ?? post);
  await persist(merged, updatedById.size);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
