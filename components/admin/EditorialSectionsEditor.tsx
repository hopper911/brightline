"use client";

import {
  blankEditorialSection,
  blankImageBlockSectionDef,
  blankEditorialSectionFromDef,
} from "@/lib/blog-article-templates";
import type { BlogEditorialSection, BlogEditorialSectionImage } from "@/lib/blog-post-model";

type Props = {
  sections: BlogEditorialSection[];
  onChange: (sections: BlogEditorialSection[]) => void;
  onRequestSectionImage: (sectionId: string) => void;
  /** Generate body prose for one section (✦ AI). */
  onGenerateSection?: (sectionId: string) => void;
  aiBusySectionId?: string | null;
  aiDisabled?: boolean;
  tone?: "light" | "dark";
};

function newImageId() {
  return `esi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function EditorialSectionsEditor({
  sections,
  onChange,
  onRequestSectionImage,
  onGenerateSection,
  aiBusySectionId = null,
  aiDisabled = false,
  tone = "dark",
}: Props) {
  const border = tone === "light" ? "border-black/10" : "border-white/10";
  const panel = tone === "light" ? "bg-black/[0.02]" : "bg-black/30";
  const label = tone === "light" ? "text-black/70" : "text-white/70";
  const muted = tone === "light" ? "text-black/50" : "text-white/45";
  const input =
    tone === "light"
      ? "w-full rounded border border-black/15 bg-white px-3 py-2 text-sm text-black"
      : "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white";

  function updateSection(id: string, patch: Partial<BlogEditorialSection>) {
    onChange(sections.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function moveSection(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[index], next[j]] = [next[j]!, next[index]!];
    onChange(next);
  }

  function duplicateSection(section: BlogEditorialSection) {
    const copy: BlogEditorialSection = {
      ...section,
      id: blankEditorialSection().id,
      heading: `${section.heading} copy`,
      kind: section.kind === "image" ? "image" : "text",
      images: section.images.map((img) => ({ ...img, id: newImageId() })),
      collapsed: false,
    };
    const index = sections.findIndex((s) => s.id === section.id);
    const next = [...sections];
    next.splice(index + 1, 0, copy);
    onChange(next);
  }

  function removeSection(id: string) {
    onChange(sections.filter((s) => s.id !== id));
  }

  function updateImage(
    sectionId: string,
    imageId: string,
    patch: Partial<BlogEditorialSectionImage>
  ) {
    updateSection(sectionId, {
      images: (sections.find((s) => s.id === sectionId)?.images ?? []).map((img) =>
        img.id === imageId ? { ...img, ...patch } : img
      ),
    });
  }

  function removeImage(sectionId: string, imageId: string) {
    updateSection(sectionId, {
      images: (sections.find((s) => s.id === sectionId)?.images ?? []).filter(
        (img) => img.id !== imageId
      ),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={`text-sm font-medium ${label}`}>Editorial sections</p>
          <p className={`mt-0.5 text-xs ${muted}`}>
            Template structure for this draft. Writing guidance stays internal and never appears on
            the published article. Empty sections are hidden publicly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-ghost text-xs"
            onClick={() => onChange([...sections, blankEditorialSection("New section")])}
          >
            + Add section
          </button>
          <button
            type="button"
            className="btn btn-ghost text-xs"
            onClick={() =>
              onChange([
                ...sections,
                blankEditorialSectionFromDef(
                  blankImageBlockSectionDef("Image gallery", sections.length)
                ),
              ])
            }
          >
            + Add image block
          </button>
        </div>
      </div>

      {sections.length === 0 ? (
        <p className={`text-sm ${muted}`}>
          No editorial sections yet. Add one, or create a draft from a template.
        </p>
      ) : null}

      {sections.map((section, index) => (
        <div key={section.id} className={`rounded-xl border ${border} ${panel} p-4`}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-ghost text-xs"
              onClick={() => updateSection(section.id, { collapsed: !section.collapsed })}
            >
              {section.collapsed ? "Expand" : "Collapse"}
            </button>
            <button
              type="button"
              className="btn btn-ghost text-xs"
              disabled={index === 0}
              onClick={() => moveSection(index, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn btn-ghost text-xs"
              disabled={index === sections.length - 1}
              onClick={() => moveSection(index, 1)}
            >
              ↓
            </button>
            <button
              type="button"
              className="btn btn-ghost text-xs"
              onClick={() => duplicateSection(section)}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="btn btn-ghost text-xs text-red-300"
              onClick={() => removeSection(section.id)}
            >
              Remove
            </button>
            <span className={`ml-auto text-[0.65rem] uppercase tracking-[0.14em] ${muted}`}>
              {section.kind === "image" ? "Image block" : "Section"} {index + 1}
            </span>
          </div>

          <div className="mt-3">
            <p className={`mb-1 text-xs ${muted}`}>Heading</p>
            <input
              value={section.heading}
              onChange={(e) => updateSection(section.id, { heading: e.target.value })}
              className={input}
            />
          </div>

          {!section.collapsed ? (
            <div className="mt-4 space-y-4">
              <div className={`rounded-lg border ${border} bg-black/20 px-3 py-2`}>
                <p className="mb-1 text-[0.65rem] uppercase tracking-[0.14em] text-amber-200/70">
                  Internal writing guidance — not published
                </p>
                <textarea
                  value={section.guidance}
                  onChange={(e) => updateSection(section.id, { guidance: e.target.value })}
                  rows={2}
                  placeholder="Optional notes for the writer (never shown publicly)"
                  className={input}
                />
              </div>

              {section.kind !== "image" ? (
                <>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className={`text-xs ${muted}`}>Body</p>
                      {onGenerateSection ? (
                        <button
                          type="button"
                          disabled={aiDisabled}
                          onClick={() => onGenerateSection(section.id)}
                          className="shrink-0 rounded-lg border border-violet-400/25 bg-violet-400/10 px-2.5 py-1 text-[0.62rem] font-medium uppercase tracking-[0.14em] text-violet-200 transition hover:border-violet-400/45 hover:bg-violet-400/15 disabled:opacity-40"
                          title="Generate this section with AI"
                        >
                          {aiBusySectionId === section.id ? "…" : "✦ AI"}
                        </button>
                      ) : null}
                    </div>
                    <textarea
                      value={section.body}
                      onChange={(e) => updateSection(section.id, { body: e.target.value })}
                      rows={5}
                      placeholder="Write this section. Use blank lines between paragraphs."
                      className={`${input} leading-relaxed`}
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className={`mb-1 text-xs ${muted}`}>Quote</p>
                      <textarea
                        value={section.quote}
                        onChange={(e) => updateSection(section.id, { quote: e.target.value })}
                        rows={2}
                        className={input}
                        placeholder="Optional pull quote"
                      />
                    </div>
                    <div>
                      <p className={`mb-1 text-xs ${muted}`}>Quote attribution</p>
                      <input
                        value={section.quoteAttribution}
                        onChange={(e) =>
                          updateSection(section.id, { quoteAttribution: e.target.value })
                        }
                        className={input}
                        placeholder="Optional"
                      />
                    </div>
                  </div>
                </>
              ) : null}

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className={`text-xs ${muted}`}>
                    {section.kind === "image" ? "Images" : "Images & diagrams"}
                  </p>
                  <button
                    type="button"
                    className="btn btn-ghost text-xs"
                    onClick={() => onRequestSectionImage(section.id)}
                  >
                    Choose from R2
                  </button>
                </div>
                {section.images.length === 0 ? (
                  <p className={`text-xs ${muted}`}>No images in this section yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {section.images.map((img) => (
                      <li
                        key={img.id}
                        className={`rounded-lg border ${border} space-y-2 p-3`}
                      >
                        <p className={`break-all font-mono text-[0.65rem] ${muted}`}>{img.url}</p>
                        <input
                          value={img.alt}
                          onChange={(e) =>
                            updateImage(section.id, img.id, { alt: e.target.value })
                          }
                          className={input}
                          placeholder="Alt text"
                        />
                        <input
                          value={img.caption}
                          onChange={(e) =>
                            updateImage(section.id, img.id, { caption: e.target.value })
                          }
                          className={input}
                          placeholder="Caption"
                        />
                        <button
                          type="button"
                          className="btn btn-ghost text-xs text-red-300"
                          onClick={() => removeImage(section.id, img.id)}
                        >
                          Remove image
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <p className={`mt-2 text-xs ${muted}`}>Collapsed — expand to edit content.</p>
          )}
        </div>
      ))}
    </div>
  );
}

/** Helper for parent: append an R2-picked image to a section. */
export function appendEditorialSectionImage(
  sections: BlogEditorialSection[],
  sectionId: string,
  url: string,
  alt = ""
): BlogEditorialSection[] {
  return sections.map((section) =>
    section.id !== sectionId
      ? section
      : {
          ...section,
          images: [
            ...section.images,
            { id: newImageId(), url, alt, caption: "" },
          ],
        }
  );
}
