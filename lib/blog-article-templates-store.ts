/**
 * Server-only persistence for editorial article templates (SiteSetting).
 */
import { prisma } from "@/lib/prisma";
import {
  blankTemplateStore,
  mergeSeedIntoStore,
  normalizeTemplateStore,
  type BlogArticleTemplateStore,
} from "@/lib/blog-article-templates";

export const BLOG_ARTICLE_TEMPLATES_SETTING_KEY = "blog_article_templates:v1";

export async function getBlogArticleTemplateStore(): Promise<BlogArticleTemplateStore> {
  try {
    const setting = await prisma.siteSetting.findUnique({
      where: { key: BLOG_ARTICLE_TEMPLATES_SETTING_KEY },
      select: { value: true },
    });
    if (!setting?.value) {
      const seeded = blankTemplateStore();
      await saveBlogArticleTemplateStore(seeded);
      return seeded;
    }
    const parsed = JSON.parse(setting.value) as unknown;
    const merged = mergeSeedIntoStore(normalizeTemplateStore(parsed));
    // Persist merge so system keys remain present after upgrades
    const raw = setting.value;
    const normalizedJson = JSON.stringify(merged);
    if (raw !== normalizedJson) {
      await saveBlogArticleTemplateStore(merged);
    }
    return merged;
  } catch {
    return blankTemplateStore();
  }
}

/** Idempotent ensure — returns store after seed merge. */
export async function ensureBlogArticleTemplates(): Promise<BlogArticleTemplateStore> {
  return getBlogArticleTemplateStore();
}

export async function saveBlogArticleTemplateStore(
  input: unknown
): Promise<BlogArticleTemplateStore> {
  const store = mergeSeedIntoStore(normalizeTemplateStore(input));
  await prisma.siteSetting.upsert({
    where: { key: BLOG_ARTICLE_TEMPLATES_SETTING_KEY },
    create: { key: BLOG_ARTICLE_TEMPLATES_SETTING_KEY, value: JSON.stringify(store) },
    update: { value: JSON.stringify(store) },
  });
  return store;
}
