"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  blankImageBlockSectionDef,
  createBlankCustomTemplate,
  duplicateTemplate,
  type BlogArticleTemplate,
  type BlogArticleTemplateSectionDef,
  type BlogArticleTemplateStore,
} from "@/lib/blog-article-templates";
import { getPublicR2Url } from "@/lib/r2";
import { pickToStoredMediaRef } from "@/lib/r2-browser-prefixes";
import R2BrowserModal, { type R2BrowserPick } from "../../work/R2BrowserModal";

type Props = {
  initialStore: BlogArticleTemplateStore;
};

function newSectionId() {
  return `sec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function newImageId() {
  return `esi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function BlogTemplatesClient({ initialStore }: Props) {
  const [store, setStore] = useState(initialStore);
  const [selectedId, setSelectedId] = useState(
    initialStore.templates.find((t) => !t.archived)?.id ?? initialStore.templates[0]?.id ?? ""
  );
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");
  const [aiBusySectionId, setAiBusySectionId] = useState<string | null>(null);
  const [aiError, setAiError] = useState("");
  const [imageTargetSectionId, setImageTargetSectionId] = useState<string | null>(null);

  const selected = useMemo(
    () => store.templates.find((t) => t.id === selectedId) ?? null,
    [store.templates, selectedId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.templates
      .filter((t) => (showArchived ? true : !t.archived))
      .filter((t) => {
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.key.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [store.templates, query, showArchived]);

  function updateTemplate(id: string, patch: Partial<BlogArticleTemplate>) {
    setStore((current) => ({
      ...current,
      templates: current.templates.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t
      ),
    }));
  }

  function updateSelected(patch: Partial<BlogArticleTemplate>) {
    if (!selected) return;
    updateTemplate(selected.id, patch);
  }

  function updateSections(sections: BlogArticleTemplateSectionDef[]) {
    updateSelected({
      sections: sections.map((s, i) => ({ ...s, sortOrder: i })),
    });
  }

  async function generateSectionGuidance(sectionId: string) {
    if (!selected) return;
    const templateId = selected.id;
    const section = selected.sections.find((item) => item.id === sectionId);
    if (!section) return;
    if (
      section.guidance.trim() &&
      !window.confirm(`Replace guidance for “${section.heading || "section"}” with an AI draft?`)
    ) {
      return;
    }

    setAiBusySectionId(sectionId);
    setAiError("");
    try {
      const res = await fetch("/api/admin/blog-posts/assist", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "templateSectionGuidance",
          draft: {
            title: selected.name,
            excerpt: selected.description,
            format: "journal",
            editorialSection: {
              heading: section.heading,
              guidance: section.guidance,
              templateName: selected.name,
              templateDescription: selected.description,
              siblingHeadings: selected.sections
                .filter((item) => item.id !== section.id)
                .map((item) => item.heading)
                .filter(Boolean),
            },
          },
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        result?: { editorialSectionGuidance?: string };
        error?: string;
      };
      if (!res.ok || !json.ok || !json.result?.editorialSectionGuidance) {
        throw new Error(json.error ?? "AI assist failed.");
      }
      const guidance = json.result.editorialSectionGuidance;
      setStore((current) => ({
        ...current,
        templates: current.templates.map((template) => {
          if (template.id !== templateId) return template;
          return {
            ...template,
            updatedAt: new Date().toISOString(),
            sections: template.sections.map((item, i) =>
              item.id === sectionId
                ? { ...item, guidance, sortOrder: i }
                : { ...item, sortOrder: i }
            ),
          };
        }),
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI assist failed.");
    } finally {
      setAiBusySectionId(null);
    }
  }

  async function save() {
    setSaveStatus("saving");
    setSaveError("");
    try {
      const res = await fetch("/api/admin/blog-templates", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        store?: BlogArticleTemplateStore;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.store) {
        throw new Error(json.error || "Save failed.");
      }
      setStore(json.store);
      setSaveStatus("saved");
    } catch (err) {
      setSaveStatus("error");
      setSaveError(err instanceof Error ? err.message : "Save failed.");
    }
  }

  function createCustom() {
    const tpl = createBlankCustomTemplate({ name: "Custom template" });
    setStore((current) => ({ ...current, templates: [...current.templates, tpl] }));
    setSelectedId(tpl.id);
  }

  function dupSelected() {
    if (!selected) return;
    const copy = duplicateTemplate(selected);
    setStore((current) => ({ ...current, templates: [...current.templates, copy] }));
    setSelectedId(copy.id);
  }

  function archiveSelected() {
    if (!selected) return;
    updateSelected({ archived: !selected.archived });
  }

  function categoryName(key: string) {
    return store.categories.find((c) => c.key === key)?.name || key;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.35em] text-white/50">Blog</p>
          <h1 className="mt-2 font-display text-4xl text-white">Article templates</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/70">
            Reusable editorial structures for new journal drafts. Editing a template does not change
            articles already created from it.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/blog" className="btn btn-ghost">
            Back to Blog
          </Link>
          <button type="button" className="btn btn-ghost" onClick={createCustom}>
            New custom
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saveStatus === "saving"}
            onClick={() => void save()}
          >
            {saveStatus === "saving" ? "Saving…" : "Save templates"}
          </button>
        </div>
      </div>

      {saveStatus === "saved" ? (
        <p className="mt-3 text-sm text-emerald-300/90">Templates saved.</p>
      ) : null}
      {saveError ? <p className="mt-3 text-sm text-red-300">{saveError}</p> : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
          />
          <label className="flex items-center gap-2 text-xs text-white/55">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Show archived
          </label>
          <ul className="space-y-1">
            {filtered.map((tpl) => (
              <li key={tpl.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(tpl.id)}
                  className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                    tpl.id === selectedId
                      ? "border-white/30 bg-white/10 text-white"
                      : "border-white/10 bg-white/[0.02] text-white/70"
                  }`}
                >
                  <span className="block font-medium">{tpl.name}</span>
                  <span className="mt-0.5 block text-[0.65rem] uppercase tracking-[0.14em] text-white/40">
                    {tpl.key}
                    {tpl.archived ? " · archived" : ""}
                    {tpl.isSystem ? " · system" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {selected ? (
          <div className="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-6">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-ghost text-xs" onClick={dupSelected}>
                Duplicate
              </button>
              {!selected.isSystem ? (
                <button type="button" className="btn btn-ghost text-xs" onClick={archiveSelected}>
                  {selected.archived ? "Unarchive" : "Archive"}
                </button>
              ) : (
                <span className="self-center text-xs text-white/40">
                  System template — always available; duplicate to customize, or edit sections in place.
                </span>
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-[0.16em] text-white/45">Name</span>
              <input
                value={selected.name}
                onChange={(e) => updateSelected({ name: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-[0.16em] text-white/45">Key</span>
              <input
                value={selected.key}
                disabled={selected.isSystem}
                onChange={(e) =>
                  updateSelected({
                    key: e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9_]/g, "")
                      .slice(0, 32),
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 font-mono text-xs text-white disabled:opacity-50"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-[0.16em] text-white/45">Description</span>
              <textarea
                value={selected.description}
                onChange={(e) => updateSelected({ description: e.target.value })}
                rows={2}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-[0.16em] text-white/45">Category</span>
              <select
                value={selected.categoryKey}
                onChange={(e) => updateSelected({ categoryKey: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white"
              >
                {store.categories.map((cat) => (
                  <option key={cat.key} value={cat.key}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-white/40">{categoryName(selected.categoryKey)}</p>
            </label>

            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-[0.16em] text-white/45">Icon token</span>
              <input
                value={selected.icon}
                onChange={(e) => updateSelected({ icon: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white"
              />
            </label>

            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs uppercase tracking-[0.16em] text-white/45">Sections</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-ghost text-xs"
                    onClick={() =>
                      updateSections([
                        ...selected.sections,
                        {
                          id: newSectionId(),
                          key: `section_${selected.sections.length + 1}`,
                          heading: "New section",
                          guidance: "",
                          sortOrder: selected.sections.length,
                          kind: "text",
                          images: [],
                        },
                      ])
                    }
                  >
                    + Add section
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost text-xs"
                    onClick={() =>
                      updateSections([
                        ...selected.sections,
                        blankImageBlockSectionDef("Image gallery", selected.sections.length),
                      ])
                    }
                  >
                    + Add image block
                  </button>
                </div>
              </div>
              <ul className="space-y-3">
                {selected.sections.map((section, index) => (
                  <li
                    key={section.id}
                    className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-ghost text-xs"
                        disabled={index === 0}
                        onClick={() => {
                          const next = [...selected.sections];
                          [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                          updateSections(next);
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost text-xs"
                        disabled={index === selected.sections.length - 1}
                        onClick={() => {
                          const next = [...selected.sections];
                          [next[index + 1], next[index]] = [next[index]!, next[index + 1]!];
                          updateSections(next);
                        }}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost text-xs text-red-300"
                        onClick={() =>
                          updateSections(selected.sections.filter((s) => s.id !== section.id))
                        }
                      >
                        Remove
                      </button>
                      <span className="ml-auto text-[0.65rem] uppercase tracking-[0.14em] text-white/40">
                        {section.kind === "image" ? "Image block" : "Section"}
                      </span>
                    </div>
                    <input
                      value={section.heading}
                      onChange={(e) => {
                        const next = selected.sections.map((s) =>
                          s.id === section.id ? { ...s, heading: e.target.value } : s
                        );
                        updateSections(next);
                      }}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
                      placeholder="Heading"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[0.65rem] uppercase tracking-[0.14em] text-white/40">
                        Writing guidance
                      </p>
                      <button
                        type="button"
                        disabled={aiBusySectionId !== null}
                        onClick={() => void generateSectionGuidance(section.id)}
                        className="shrink-0 rounded-lg border border-violet-400/25 bg-violet-400/10 px-2.5 py-1 text-[0.62rem] font-medium uppercase tracking-[0.14em] text-violet-200 transition hover:border-violet-400/45 hover:bg-violet-400/15 disabled:opacity-40"
                        title="Generate writing guidance with AI"
                      >
                        {aiBusySectionId === section.id ? "…" : "✦ AI"}
                      </button>
                    </div>
                    <textarea
                      value={section.guidance}
                      onChange={(e) => {
                        const next = selected.sections.map((s) =>
                          s.id === section.id ? { ...s, guidance: e.target.value } : s
                        );
                        updateSections(next);
                      }}
                      rows={2}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
                      placeholder="Internal writing guidance"
                    />
                    {section.kind === "image" ? (
                      <div className="space-y-2 rounded-lg border border-white/10 bg-black/20 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[0.65rem] uppercase tracking-[0.14em] text-white/40">
                            Starter images
                          </p>
                          <button
                            type="button"
                            className="btn btn-ghost text-xs"
                            onClick={() => setImageTargetSectionId(section.id)}
                          >
                            Choose from R2
                          </button>
                        </div>
                        <p className="text-xs text-white/40">
                          Copied into new drafts from this template. Editing a draft later does not
                          change the template.
                        </p>
                        {(section.images ?? []).length === 0 ? (
                          <p className="text-xs text-white/45">No starter images yet.</p>
                        ) : (
                          <ul className="space-y-2">
                            {(section.images ?? []).map((img) => (
                              <li
                                key={img.id}
                                className="space-y-2 rounded-lg border border-white/10 p-3"
                              >
                                <p className="break-all font-mono text-[0.65rem] text-white/45">
                                  {img.url}
                                </p>
                                <input
                                  value={img.alt}
                                  onChange={(e) => {
                                    updateSections(
                                      selected.sections.map((s) =>
                                        s.id !== section.id
                                          ? s
                                          : {
                                              ...s,
                                              images: s.images.map((item) =>
                                                item.id === img.id
                                                  ? { ...item, alt: e.target.value }
                                                  : item
                                              ),
                                            }
                                      )
                                    );
                                  }}
                                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
                                  placeholder="Alt text"
                                />
                                <input
                                  value={img.caption}
                                  onChange={(e) => {
                                    updateSections(
                                      selected.sections.map((s) =>
                                        s.id !== section.id
                                          ? s
                                          : {
                                              ...s,
                                              images: s.images.map((item) =>
                                                item.id === img.id
                                                  ? { ...item, caption: e.target.value }
                                                  : item
                                              ),
                                            }
                                      )
                                    );
                                  }}
                                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
                                  placeholder="Caption"
                                />
                                <button
                                  type="button"
                                  className="btn btn-ghost text-xs text-red-300"
                                  onClick={() =>
                                    updateSections(
                                      selected.sections.map((s) =>
                                        s.id !== section.id
                                          ? s
                                          : {
                                              ...s,
                                              images: s.images.filter((item) => item.id !== img.id),
                                            }
                                      )
                                    )
                                  }
                                >
                                  Remove image
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              {aiError ? <p className="mt-2 text-xs text-red-300">{aiError}</p> : null}
              {selected.sections.length === 0 ? (
                <p className="text-sm text-white/45">No sections — behaves like Blank Article.</p>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="text-sm text-white/55">Select a template.</p>
        )}
      </div>

      <R2BrowserModal
        isOpen={Boolean(imageTargetSectionId)}
        onClose={() => setImageTargetSectionId(null)}
        mode="multiple"
        mediaRoot="portfolio"
        initialPortfolioFolder="web_full"
        onAddKeys={async (picks: R2BrowserPick[]) => {
          const sectionId = imageTargetSectionId;
          if (!sectionId) return;
          const urls = picks.map(pickToStoredMediaRef).map(getPublicR2Url).filter(Boolean);
          if (urls.length === 0) {
            setImageTargetSectionId(null);
            return;
          }
          setStore((current) => ({
            ...current,
            templates: current.templates.map((template) => {
              if (template.id !== selectedId) return template;
              return {
                ...template,
                updatedAt: new Date().toISOString(),
                sections: template.sections.map((section, i) =>
                  section.id !== sectionId
                    ? { ...section, sortOrder: i }
                    : {
                        ...section,
                        sortOrder: i,
                        kind: "image",
                        images: [
                          ...(section.images ?? []),
                          ...urls.map((url) => ({
                            id: newImageId(),
                            url,
                            alt: "",
                            caption: "",
                          })),
                        ].slice(0, 24),
                      }
                ),
              };
            }),
          }));
          setImageTargetSectionId(null);
        }}
      />
    </div>
  );
}
