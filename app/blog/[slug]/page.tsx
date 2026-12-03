import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AssignedPageBackground from "@/components/AssignedPageBackground";
import Reveal from "@/components/Reveal";
import BlogArticleSections from "@/components/blog/BlogArticleSections";
import BlogPostFooter from "@/components/blog/BlogPostFooter";
import { BRAND, getUrl } from "@/lib/config/brand";
import { safeJsonLdScript } from "@/lib/safe-json-ld";
import {
  formatBlogDate,
  getPublishedBlogPostBySlug,
  getPublishedBlogPosts,
} from "@/lib/blog-posts";
import {
  estimateBlogReadingMinutes,
  formatBlogReadingTime,
} from "@/lib/blog-reading-time";
import { resolveJournalArticleMediaUrl } from "@/lib/journal-media";
import { pageKeyBlogPost } from "@/lib/page-backgrounds";
import { cleanStoryChapters } from "@/lib/story-chapters";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedBlogPostBySlug(slug);
  if (!post || post.format === "travel") {
    return { title: `Journal · ${BRAND.name}` };
  }

  const title = post.seoTitle || `${post.title} · ${BRAND.name}`;
  const description = post.seoDescription || post.excerpt || post.title;
  const ogImage = post.ogImageUrl?.trim() || post.coverImageUrl?.trim() || "";

  return {
    title,
    description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title,
      description,
      url: `/blog/${post.slug}`,
      ...(ogImage
        ? { images: [{ url: ogImage, alt: post.coverImageAlt || post.title }] }
        : {}),
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedBlogPostBySlug(slug);
  if (!post) notFound();
  if (post.format === "travel") {
    redirect(`/travel/${post.slug}`);
  }

  const allPosts = await getPublishedBlogPosts();
  const index = allPosts.findIndex((item) => item.id === post.id);
  const previous = index > 0 ? allPosts[index - 1] : null;
  const next = index >= 0 && index < allPosts.length - 1 ? allPosts[index + 1] : null;
  const useStories = cleanStoryChapters(post.storyChapters).length > 0;
  const related = (post.relatedPostIds || [])
    .map((id) => allPosts.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const ogImage = post.ogImageUrl?.trim() || post.coverImageUrl?.trim() || "";
  const readingLabel = formatBlogReadingTime(estimateBlogReadingMinutes(post));

  return (
    <>
      <AssignedPageBackground
        pageKey={pageKeyBlogPost(post.slug)}
        fallbackMedia={
          resolveJournalArticleMediaUrl(post.coverImageUrl) || post.coverImageUrl
        }
      />
      <article className="section-pad relative z-[2] mx-auto max-w-3xl px-6 lg:px-10">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLdScript({
              "@context": "https://schema.org",
              "@type": "BlogPosting",
              headline: post.title,
              description: post.excerpt || post.seoDescription,
              datePublished: post.publishedAt,
              dateModified: post.updatedAt,
              author: { "@type": "Organization", name: post.author || BRAND.name },
              publisher: { "@type": "Organization", name: BRAND.name, url: getUrl() },
              ...(ogImage ? { image: [ogImage] } : {}),
              mainEntityOfPage: getUrl(`/blog/${post.slug}`),
            }),
          }}
        />

        <Reveal>
          <Link
            href="/blog"
            className="text-xs uppercase tracking-[0.28em] text-white/55 hover:text-white"
          >
            ← Back to journal
          </Link>
          <p className="mt-6 text-[0.65rem] uppercase tracking-[0.28em] text-white/50">
            {formatBlogDate(post.publishedAt ?? post.updatedAt)}
            {post.author ? ` · ${post.author}` : ""}
            {post.collection?.trim() ? ` · ${post.collection.trim()}` : ""}
            {readingLabel ? ` · ${readingLabel}` : ""}
          </p>
          <h1 className="mt-4 font-display text-4xl leading-tight text-white md:text-5xl">
            {post.title}
          </h1>
          {post.subtitle?.trim() ? (
            <p className="mt-3 text-lg leading-snug text-white/65">{post.subtitle.trim()}</p>
          ) : null}
          {post.excerpt ? (
            <p className="mt-5 text-lg leading-relaxed text-white/78">{post.excerpt}</p>
          ) : null}
          {!useStories && post.pullQuote ? (
            <blockquote className="mt-8 border-l border-white/25 pl-5 font-display text-xl leading-snug text-white/88">
              {post.pullQuote}
            </blockquote>
          ) : null}
        </Reveal>

        <BlogArticleSections post={post} />

        {related.length > 0 ? (
          <Reveal className="mt-16" delay={0.08}>
            <p className="text-[0.65rem] uppercase tracking-[0.28em] text-white/45">
              Related articles
            </p>
            <ul className="mt-4 space-y-3">
              {related.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/blog/${item.slug}`}
                    className="font-display text-lg text-white/90 hover:text-white"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>
        ) : null}

        <BlogPostFooter tags={post.tags} previous={previous} next={next} />
      </article>
    </>
  );
}
