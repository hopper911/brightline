"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BLOG_ARTICLE_STARTER_PRESETS,
  type BlogArticleStarterPreset,
  type BlogArticleTemplate,
  type BlogArticleTemplateStore,
} from "@/lib/blog-article-templates";

type Props = {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: BlogArticleTemplate, title: string) => void;
  onSelectPreset: (preset: BlogArticleStarterPreset, store: BlogArticleTemplateStore) => void;
};

const ICON_LABEL: Record<string, string> = {
  compass: "◎",
  briefcase: "▣",
  network: "⬡",
  scan: "▦",
  camera: "◉",
  building: "⌂",
  hexagon: "⬢",
  notebook: "▤",
  users: "☺",
  pen: "✎",
  flask: "⚗",
  hammer: "⚒",
  file: "◻",
};

export default function BlogTemplatePicker({
  open,
  onClose,
  onSelectTemplate,
  onSelectPreset,
}: Props) {
  const [store, setStore] = useState<BlogArticleTemplateStore | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [categoryKey, setCategoryKey] = useState<string>("all");
  const [preview, setPreview] = useState<BlogArticleTemplate | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [pendingTemplate, setPendingTemplate] = useState<BlogArticleTemplate | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const res = await fetch("/api/admin/blog-templates", { credentials: "include" });
        const json = (await res.json()) as {
          ok?: boolean;
          store?: BlogArticleTemplateStore;
          error?: string;
        };
        if (!res.ok || !json.ok || !json.store) {
          throw new Error(json.error || "Failed to load templates.");
        }
        if (!cancelled) setStore(json.store);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load templates.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setPreview(null);
      setPendingTemplate(null);
      setTitleDraft("");
      setQuery("");
      setCategoryKey("all");
    }
  }, [open]);

  const templates = useMemo(() => {
    if (!store) return [];
    const q = query.trim().toLowerCase();
    return store.templates
      .filter((t) => !t.archived)
      .filter((t) => (categoryKey === "all" ? true : t.categoryKey === categoryKey))
      .filter((t) => {
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.key.toLowerCase().includes(q)
        );
      });
  }, [store, query, categoryKey]);

  const categoryName = (key: string) =>
    store?.categories.find((c) => c.key === key)?.name || key;

  if (!open) return null;

  function confirmUse(template: BlogArticleTemplate) {
    setPendingTemplate(template);
    setTitleDraft(template.key === "E01" ? "New blog post" : template.name);
    setPreview(null);
  }

  function submitTitle() {
    if (!pendingTemplate) return;
    const title = titleDraft.trim() || "New blog post";
    onSelectTemplate(pendingTemplate, title);
    setPendingTemplate(null);
    setTitleDraft("");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-4 sm:items-center">
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close template picker"
        onClick={onClose}
      />
      <div className="relative z-[81] flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0c0c0c] shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-white/50">Editorial templates</p>
            <h2 className="mt-1 font-display text-2xl text-white">New journal article</h2>
            <p className="mt-1 text-sm text-white/55">
              Choose a structure, then fill sections manually. Nothing is published until you save and
              publish.
            </p>
          </div>
          <button type="button" className="btn btn-ghost text-xs" onClick={onClose}>
            Cancel
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates…"
            className="min-w-[12rem] flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`rounded-full border px-3 py-1 text-[0.65rem] uppercase tracking-[0.16em] ${
                categoryKey === "all"
                  ? "border-white/40 text-white"
                  : "border-white/10 text-white/55"
              }`}
              onClick={() => setCategoryKey("all")}
            >
              All
            </button>
            {(store?.categories ?? []).map((cat) => (
              <button
                key={cat.key}
                type="button"
                className={`rounded-full border px-3 py-1 text-[0.65rem] uppercase tracking-[0.16em] ${
                  categoryKey === cat.key
                    ? "border-white/40 text-white"
                    : "border-white/10 text-white/55"
                }`}
                onClick={() => setCategoryKey(cat.key)}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {loading ? <p className="text-sm text-white/55">Loading templates…</p> : null}
          {error ? <p className="text-sm text-red-300">{error}</p> : null}

          {!loading && !error ? (
            <>
              <div className="mb-6">
                <p className="text-xs uppercase tracking-[0.22em] text-white/45">Starter presets</p>
                <p className="mt-1 text-xs text-white/40">
                  Optional titled drafts — only created when you click Use preset.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {BLOG_ARTICLE_STARTER_PRESETS.map((preset) => (
                    <div
                      key={preset.id}
                      className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4"
                    >
                      <p className="text-sm font-medium text-white">{preset.title}</p>
                      <p className="mt-1 text-xs text-white/50">{preset.description}</p>
                      <p className="mt-2 text-[0.65rem] uppercase tracking-[0.14em] text-amber-100/70">
                        {preset.collection}
                      </p>
                      <button
                        type="button"
                        className="btn btn-ghost mt-3 text-xs"
                        disabled={!store}
                        onClick={() => {
                          if (!store) return;
                          onSelectPreset(preset, store);
                          onClose();
                        }}
                      >
                        Use preset
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {templates.map((template) => (
                  <article
                    key={template.id}
                    className="flex flex-col rounded-xl border border-white/10 bg-white/[0.03] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-lg text-white/70"
                        aria-hidden
                      >
                        {ICON_LABEL[template.icon] || "◻"}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white">{template.name}</p>
                        <p className="mt-0.5 text-[0.65rem] uppercase tracking-[0.14em] text-white/40">
                          {template.key} · {categoryName(template.categoryKey)}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 flex-1 text-xs leading-relaxed text-white/55">
                      {template.description}
                    </p>
                    <p className="mt-3 text-[0.65rem] uppercase tracking-[0.14em] text-white/40">
                      {template.sections.length === 0
                        ? "No predefined sections"
                        : `${template.sections.length} sections`}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn btn-ghost text-xs"
                        onClick={() => setPreview(template)}
                        disabled={template.sections.length === 0}
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary text-xs"
                        onClick={() => confirmUse(template)}
                      >
                        Use template
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {templates.length === 0 ? (
                <p className="mt-4 text-sm text-white/50">No templates match this filter.</p>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {preview ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#111] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-white/45">Preview</p>
                <h3 className="mt-1 font-display text-xl text-white">{preview.name}</h3>
                <p className="mt-1 text-sm text-white/55">{preview.description}</p>
              </div>
              <button type="button" className="btn btn-ghost text-xs" onClick={() => setPreview(null)}>
                Close
              </button>
            </div>
            <ol className="mt-5 space-y-3">
              {preview.sections.map((section, index) => (
                <li key={section.id} className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-sm text-white">
                    <span className="text-white/40">{index + 1}.</span> {section.heading}
                    {section.kind === "image" ? (
                      <span className="ml-2 text-[0.65rem] uppercase tracking-[0.14em] text-white/40">
                        Image block
                        {(section.images?.length ?? 0) > 0
                          ? ` · ${section.images.length} starter`
                          : ""}
                      </span>
                    ) : null}
                  </p>
                  {section.guidance ? (
                    <p className="mt-1 text-xs text-white/45">
                      <span className="uppercase tracking-[0.12em] text-white/35">Guidance · </span>
                      {section.guidance}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="btn btn-primary mt-5 w-full text-xs"
              onClick={() => confirmUse(preview)}
            >
              Use this template
            </button>
          </div>
        </div>
      ) : null}

      {pendingTemplate ? (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111] p-5">
            <p className="text-xs uppercase tracking-[0.22em] text-white/45">Article title</p>
            <h3 className="mt-1 font-display text-xl text-white">{pendingTemplate.name}</h3>
            <input
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitTitle();
              }}
              className="mt-4 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white"
              placeholder="Article title"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn btn-ghost text-xs"
                onClick={() => setPendingTemplate(null)}
              >
                Back
              </button>
              <button type="button" className="btn btn-primary text-xs" onClick={submitTitle}>
                Create draft
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
