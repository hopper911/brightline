/**
 * Deterministic Brightline editorial polish for imported journal drafts.
 * No model calls — safe when AI is rate-limited. Keeps status DRAFT.
 *
 *   EXISTING_JSON=tmp/blog-posts-formatted.json OUT_JSON=tmp/blog-posts-polished.json npx tsx scripts/polish-imported-journal-local.ts
 */
import fs from "node:fs";
import path from "node:path";

import { IMPORTED_JOURNAL_SLUGS, normalizeImportedBlogBody } from "@/lib/blog-imported";
import type { BlogPost } from "@/lib/blog-post-model";
import { canonicalizeJournalMediaRef } from "@/lib/journal-media";

const EXISTING_JSON = process.env.EXISTING_JSON?.trim() || "tmp/blog-posts-formatted.json";
const OUT_JSON = process.env.OUT_JSON?.trim() || "tmp/blog-posts-polished.json";

const FOOD_BODY = `Food photography for BRIGHTLINE is built around appetite, light, and material honesty — steam, glaze, crumb, and the quiet geometry of a plated dish.

This gallery collects studio and on-location frames from commercial and editorial work: controlled highlights, deep blacks, and color that stays true to the ingredient.

Review the set, refine sequencing in admin, then publish when the story is ready for the Journal.`;

const TITLE_OVERRIDES: Record<string, string> = {
  "waldo-ux-ui-case-study": "Waldo App: UX/UI Case Study",
  "eshave-ux-ui-case-study": "eShave: UX/UI Case Study",
  "about-kiril-mironyuk": "About Kiril Mironyuk",
  "photo-retouching": "Photo Retouching",
  "graphic-design": "Graphic Design",
  "food-photography": "Food Photography",
  "photography": "Photography",
  erny: "ERNY",
};

function excerptFrom(text: string, fallback: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  if (clean.length <= 160) return clean;
  const cut = clean.slice(0, 157);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function polishBody(slug: string, body: string, title: string, galleryCount: number) {
  let next = normalizeImportedBlogBody(body)
    .replace(/\u00eaShave/gi, "eShave")
    .replace(/\bêShave\b/gi, "eShave");
  if (slug === "food-photography" && !next.trim()) {
    next = FOOD_BODY;
  }
  if (slug === "about-kiril-mironyuk") {
    next = normalizeImportedBlogBody(
      [
        "Kiril Mironyuk is a UX/UI, product, and graphic designer focused on functional, human-centered work for websites, mobile applications, and software.",
        "The practice spans user flows, wireframes, interactive prototypes, and refined visual systems — with photography and retouching woven through commercial storytelling.",
        "BRIGHTLINE Journal holds selected studies and galleries from that archive.",
      ].join("\n\n")
    );
  }
  if (!next.trim() && galleryCount > 0) {
    next = normalizeImportedBlogBody(
      [
        `${title} — a curated gallery from the BRIGHTLINE archive.`,
        `${galleryCount} images are sequenced for review. Adjust order, captions, and cover in admin before publishing to the Journal.`,
      ].join("\n\n")
    );
  }
  return next;
}

function polishPost(post: BlogPost): BlogPost {
  const title = TITLE_OVERRIDES[post.slug] || post.title.replace(/\s+:\s+/g, ": ").trim();
  const coverImageUrl = canonicalizeJournalMediaRef(post.coverImageUrl);
  const galleryImages = (post.galleryImages || [])
    .map((image, index) => ({
      ...image,
      url: canonicalizeJournalMediaRef(image.url),
      alt: `${title} — ${String(index + 2).padStart(2, "0")}`,
    }))
    .filter((image) => Boolean(image.url));

  const body = polishBody(post.slug, post.body, title, galleryImages.length);
  const excerpt = excerptFrom(body || post.excerpt || title, title);
  const seoTitle = `${title} · BRIGHTLINE Photography`;
  const seoDescription = excerptFrom(excerpt, title);

  return {
    ...post,
    title,
    excerpt,
    body,
    coverImageUrl,
    coverImageAlt: title,
    galleryImages,
    seoTitle,
    seoDescription,
    author: post.author || "BRIGHTLINE",
    status: "DRAFT",
    showInJournal: true,
    updatedAt: new Date().toISOString(),
  };
}

function main() {
  const absIn = path.isAbsolute(EXISTING_JSON)
    ? EXISTING_JSON
    : path.join(process.cwd(), EXISTING_JSON);
  const posts = JSON.parse(fs.readFileSync(absIn, "utf8")) as BlogPost[];
  const managed = new Set<string>(IMPORTED_JOURNAL_SLUGS);
  let changed = 0;
  const next = posts.map((post) => {
    if (!managed.has(post.slug)) return post;
    changed += 1;
    const polished = polishPost(post);
    console.log(
      `→ ${polished.slug}: body ${polished.body.length}, gallery ${polished.galleryImages.length}, cover ${Boolean(polished.coverImageUrl)}`
    );
    return polished;
  });

  const absOut = path.isAbsolute(OUT_JSON) ? OUT_JSON : path.join(process.cwd(), OUT_JSON);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, JSON.stringify(next, null, 2));
  console.log(`Wrote ${changed} polished drafts → ${absOut}`);
}

main();
