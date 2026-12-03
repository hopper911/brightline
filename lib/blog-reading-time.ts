/**
 * Derived reading time for journal posts — no persisted field.
 * Counts public prose only (never template guidance).
 */

import type { BlogEditorialSection, BlogPost } from "@/lib/blog-post-model";
import type { StoryChapter } from "@/lib/story-chapters";

export const BLOG_READING_WPM = 200;

function pushText(parts: string[], value: string | null | undefined) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (trimmed) parts.push(trimmed);
}

function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

function collectEditorialProse(sections: BlogEditorialSection[] | null | undefined): string[] {
  const parts: string[] = [];
  for (const section of sections ?? []) {
    pushText(parts, section.heading);
    pushText(parts, section.body);
    pushText(parts, section.quote);
    pushText(parts, section.quoteAttribution);
    for (const image of section.images ?? []) {
      pushText(parts, image.alt);
      pushText(parts, image.caption);
    }
  }
  return parts;
}

function collectStoryProse(chapters: StoryChapter[] | null | undefined): string[] {
  const parts: string[] = [];
  for (const chapter of chapters ?? []) {
    for (const block of chapter.blocks ?? []) {
      pushText(parts, block.text);
      pushText(parts, block.meta);
      pushText(parts, block.facts?.client);
      pushText(parts, block.facts?.projectType);
      pushText(parts, block.facts?.scope);
      pushText(parts, block.facts?.location);
      pushText(parts, block.facts?.year);
      pushText(parts, block.heroImageAlt);
    }
  }
  return parts;
}

/** Word count for reading-time (skips guidance / admin-only fields). */
export function countBlogReadingWords(
  post: Pick<
    BlogPost,
    | "title"
    | "subtitle"
    | "excerpt"
    | "body"
    | "pullQuote"
    | "keyTakeaways"
    | "editorialSections"
    | "storyChapters"
  >
): number {
  const parts: string[] = [];
  pushText(parts, post.title);
  pushText(parts, post.subtitle);
  pushText(parts, post.excerpt);
  pushText(parts, post.body);
  pushText(parts, post.pullQuote);
  pushText(parts, post.keyTakeaways);
  parts.push(...collectEditorialProse(post.editorialSections));
  parts.push(...collectStoryProse(post.storyChapters));
  return countWords(parts.join(" "));
}

/**
 * Minutes to read at ~200 wpm.
 * Returns 0 when there is no prose; otherwise at least 1.
 */
export function estimateBlogReadingMinutes(
  post: Pick<
    BlogPost,
    | "title"
    | "subtitle"
    | "excerpt"
    | "body"
    | "pullQuote"
    | "keyTakeaways"
    | "editorialSections"
    | "storyChapters"
  >
): number {
  const words = countBlogReadingWords(post);
  if (words <= 0) return 0;
  return Math.max(1, Math.ceil(words / BLOG_READING_WPM));
}

export function formatBlogReadingTime(minutes: number): string {
  if (minutes <= 0) return "";
  return minutes === 1 ? "1 min read" : `${minutes} min read`;
}
