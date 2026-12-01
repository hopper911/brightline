import Image from "next/image";
import Reveal from "@/components/Reveal";
import {
  editorialSectionHasPublicContent,
  type BlogEditorialSection,
} from "@/lib/blog-post-model";
import { resolveJournalArticleMediaUrl } from "@/lib/journal-media";

function paragraphs(body: string) {
  return body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
}

type Props = {
  sections: BlogEditorialSection[];
  reveal?: boolean;
};

function SectionBody({ section }: { section: BlogEditorialSection }) {
  const bodyBlocks = paragraphs(section.body);
  const quote = section.quote.trim();
  const images = section.images.filter((img) => img.url.trim());

  return (
    <section aria-labelledby={`editorial-${section.id}`} className="scroll-mt-24">
      {section.heading.trim() ? (
        <h2
          id={`editorial-${section.id}`}
          className="font-display text-2xl leading-snug text-white md:text-3xl"
        >
          {section.heading.trim()}
        </h2>
      ) : null}

      {bodyBlocks.length > 0 ? (
        <div className={`space-y-5 ${section.heading.trim() ? "mt-5" : ""}`}>
          {bodyBlocks.map((block) => (
            <p key={block.slice(0, 48)} className="text-base leading-relaxed text-white/82">
              {block}
            </p>
          ))}
        </div>
      ) : null}

      {quote ? (
        <blockquote className="mt-8 border-l border-white/25 pl-5 font-display text-xl leading-snug text-white/88">
          {quote}
          {section.quoteAttribution.trim() ? (
            <footer className="mt-3 text-xs uppercase tracking-[0.18em] text-white/45">
              {section.quoteAttribution.trim()}
            </footer>
          ) : null}
        </blockquote>
      ) : null}

      {images.length > 0 ? (
        <div className="mt-8 space-y-8">
          {images.map((img) => {
            const src = resolveJournalArticleMediaUrl(img.url);
            if (!src) return null;
            return (
              <figure key={img.id} className="space-y-3">
                <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/10 image-guard-overlay">
                  <Image
                    src={src}
                    alt={img.alt || section.heading || "Editorial image"}
                    fill
                    sizes="(min-width: 1024px) 768px, 100vw"
                    className="object-cover"
                    draggable={false}
                  />
                </div>
                {img.caption.trim() ? (
                  <figcaption className="text-xs leading-relaxed text-white/50">
                    {img.caption.trim()}
                  </figcaption>
                ) : null}
              </figure>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Public renderer for template-derived editorial sections.
 * Never renders `guidance`. Empty sections return null.
 */
export default function BlogEditorialSections({ sections, reveal = true }: Props) {
  const publicSections = sections.filter(editorialSectionHasPublicContent);
  if (publicSections.length === 0) return null;

  return (
    <div className="mt-10 space-y-14">
      {publicSections.map((section, index) =>
        reveal ? (
          <Reveal key={section.id} delay={0.05 + index * 0.02}>
            <SectionBody section={section} />
          </Reveal>
        ) : (
          <div key={section.id}>
            <SectionBody section={section} />
          </div>
        )
      )}
    </div>
  );
}
