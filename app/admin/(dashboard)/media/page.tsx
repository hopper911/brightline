"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PILLARS, PILLAR_SLUGS } from "@/lib/portfolioPillars";

type MediaLibrarySource = "brightline-work" | "mirotech-work" | "mirotech-journal";

type MediaItem = {
  id: string;
  source: MediaLibrarySource;
  kind: string;
  keyFull: string | null;
  keyThumb: string | null;
  posterKey: string | null;
  providerId: string | null;
  alt: string | null;
  previewUrl: string;
  vault: string;
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  pillarSlug: string;
  contextLabel: string;
  editHref: string;
  reviewHref: string | null;
  isHero: boolean;
};

type ProjectOption = {
  id: string;
  title: string;
  slug: string;
  pillarSlug: string;
  source: "brightline-work" | "mirotech";
};

type SourceFilter = "all" | "brightline" | "mirotech";

function sourceLabel(source: MediaLibrarySource): string {
  if (source === "brightline-work") return "Brightline";
  if (source === "mirotech-work") return "Mirotech work";
  return "Mirotech journal";
}

function isExternalHref(href: string): boolean {
  return href.startsWith("http://") || href.startsWith("https://");
}

function isDeletableMediaId(id: string): boolean {
  return Boolean(id) && !id.includes(":");
}

export default function AdminMediaPage() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pillarOptions, setPillarOptions] = useState<{ slug: string; label: string }[]>(() =>
    PILLAR_SLUGS.map((s) => ({ slug: s, label: PILLARS.find((p) => p.slug === s)?.label ?? s }))
  );
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [sectionFilter, setSectionFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [projectFilter, setProjectFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [brokenOnly, setBrokenOnly] = useState(false);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState("");

  useEffect(() => {
    async function loadPillars() {
      try {
        const res = await fetch("/api/admin/work-pillars", { credentials: "include" });
        const d = (await res.json()) as {
          ok?: boolean;
          pillars?: { slug: string; label: string }[];
        };
        if (d.ok && d.pillars?.length) {
          const pillars = d.pillars.map((p) => ({ slug: p.slug, label: p.label }));
          if (!pillars.some((p) => p.slug === "journal")) {
            pillars.push({ slug: "journal", label: "Journal" });
          }
          setPillarOptions(pillars);
        }
      } catch {
        /* keep defaults */
      }
    }
    void loadPillars();
  }, []);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError("");
      setBrokenIds(new Set());
      setSelectedIds(new Set());
      setActionMsg("");
      try {
        const params = new URLSearchParams();
        if (sourceFilter !== "all") params.set("source", sourceFilter);
        if (sectionFilter) params.set("section", sectionFilter);
        if (typeFilter) params.set("type", typeFilter);
        if (projectFilter) params.set("projectId", projectFilter);
        if (search) params.set("search", search);
        const res = await fetch(`/api/admin/media?${params}`, {
          credentials: "include",
        });
        const data = (await res.json()) as {
          ok: boolean;
          items?: MediaItem[];
          projects?: ProjectOption[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error ?? "Failed to load");
        setItems(data.items ?? []);
        setProjects(data.projects ?? []);
      } catch (e) {
        console.error(e);
        setItems([]);
        setError(e instanceof Error ? e.message : "Failed to load media.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [sourceFilter, sectionFilter, typeFilter, projectFilter, search]);

  const filteredProjects = useMemo(() => {
    if (!sectionFilter) return projects;
    return projects.filter((p) => p.pillarSlug === sectionFilter);
  }, [projects, sectionFilter]);

  const visibleItems = useMemo(() => {
    if (!brokenOnly) return items;
    return items.filter((item) => brokenIds.has(item.id));
  }, [items, brokenOnly, brokenIds]);

  const markBroken = (id: string) => {
    setBrokenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const toggleSelected = (id: string) => {
    if (!isDeletableMediaId(id)) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllBroken = () => {
    const next = new Set<string>();
    for (const id of brokenIds) {
      if (isDeletableMediaId(id)) next.add(id);
    }
    setSelectedIds(next);
    setBrokenOnly(true);
  };

  const clearSelection = () => setSelectedIds(new Set());

  async function bulkDelete(unlinkLinked: boolean) {
    const ids = [...selectedIds];
    if (!ids.length) return;
    const label = unlinkLinked
      ? `Unlink from projects and delete ${ids.length} selected media row(s)? R2 files are kept.`
      : `Delete ${ids.length} selected media row(s) only if unused (not in a project gallery/hero)? R2 files are kept.`;
    if (!window.confirm(label)) return;

    setBusy(true);
    setActionMsg("");
    try {
      const res = await fetch("/api/admin/media/bulk-delete", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, unlinkLinked }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        deletedCount?: number;
        skipped?: Array<{ id: string; reason: string }>;
        error?: string;
      };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Delete failed");
      const deletedIds = new Set(
        Array.isArray((data as { deleted?: string[] }).deleted)
          ? ((data as { deleted?: string[] }).deleted as string[])
          : []
      );
      setItems((prev) => prev.filter((item) => !deletedIds.has(item.id)));
      setSelectedIds(new Set());
      setBrokenIds((prev) => {
        const next = new Set(prev);
        for (const id of deletedIds) next.delete(id);
        return next;
      });
      const skipN = data.skipped?.length ?? 0;
      setActionMsg(
        `Deleted ${deletedIds.size || data.deletedCount || 0} row(s)` +
          (skipN ? `; skipped ${skipN} (still linked or protected).` : ".")
      );
    } catch (e) {
      setActionMsg(e instanceof Error ? e.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8">
        <p className="text-xs uppercase tracking-[0.35em] text-white/50">Media Library</p>
        <h1 className="mt-2 font-display text-3xl text-white">Media</h1>
        <p className="mt-1 text-sm text-white/70">
          Brightline <code className="text-white/80">/work</code> project media (heroes, galleries,
          backgrounds) plus Mirotech CMS case studies and journal — all R2-backed references in one
          place.
        </p>
        <p className="mt-2 text-xs text-white/45">
          Failed previews show a <strong className="text-white/60">Broken</strong> badge — select
          them to unlink/delete DB rows (R2 objects are not deleted).
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { id: "all" as const, label: "All sources" },
            { id: "brightline" as const, label: "Brightline /work" },
            { id: "mirotech" as const, label: "Mirotech CMS" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setSourceFilter(opt.id);
              setProjectFilter("");
            }}
            className={`rounded-full border px-3 py-1.5 text-xs uppercase tracking-[0.14em] ${
              sourceFilter === opt.id
                ? "border-white/40 bg-white/10 text-white"
                : "border-white/15 text-white/60 hover:border-white/30 hover:text-white"
            }`}
          >
            {opt.label}
          </button>
        ))}
        <Link
          href="/admin/r2?view=mirotech-all-media&vault=mirotech-site"
          className="rounded-full border border-white/15 px-3 py-1.5 text-xs uppercase tracking-[0.14em] text-white/60 hover:border-white/30 hover:text-white"
        >
          R2 storage
        </Link>
        <Link
          href="/admin/mirotech-media"
          className="rounded-full border border-white/15 px-3 py-1.5 text-xs uppercase tracking-[0.14em] text-white/60 hover:border-white/30 hover:text-white"
        >
          Mirotech command center
        </Link>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-4">
        <input
          type="search"
          placeholder="Search by filename…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-w-[180px] rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-sm text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
        />
        <div className="flex gap-1 rounded-lg bg-white/5 p-1">
          {pillarOptions.map((opt) => (
            <button
              key={opt.slug}
              type="button"
              onClick={() => {
                setSectionFilter(sectionFilter === opt.slug ? "" : opt.slug);
                setProjectFilter("");
              }}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                sectionFilter === opt.slug
                  ? "bg-white/20 text-white"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === "image" ? "" : "image")}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              typeFilter === "image"
                ? "border-white/40 bg-white/10 text-white"
                : "border-white/20 text-white/70 hover:border-white/30 hover:text-white"
            }`}
          >
            Images
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === "video" ? "" : "video")}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              typeFilter === "video"
                ? "border-white/40 bg-white/10 text-white"
                : "border-white/20 text-white/70 hover:border-white/30 hover:text-white"
            }`}
          >
            Videos
          </button>
          <button
            type="button"
            onClick={() => setBrokenOnly((v) => !v)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              brokenOnly
                ? "border-red-400/50 bg-red-500/15 text-red-100"
                : "border-white/20 text-white/70 hover:border-white/30 hover:text-white"
            }`}
          >
            Broken ({brokenIds.size})
          </button>
        </div>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="min-w-[220px] rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-white/40 focus:outline-none"
        >
          <option value="">All projects</option>
          {filteredProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.source === "mirotech" ? "[Mirotech] " : ""}
              {p.title} ({p.pillarSlug}/{p.slug})
            </option>
          ))}
        </select>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
        <button
          type="button"
          disabled={!brokenIds.size || busy}
          onClick={selectAllBroken}
          className="rounded-lg border border-white/20 px-3 py-1.5 text-xs uppercase tracking-[0.14em] text-white/75 hover:border-white/35 hover:text-white disabled:opacity-40"
        >
          Select all broken
        </button>
        <button
          type="button"
          disabled={!selectedIds.size || busy}
          onClick={clearSelection}
          className="rounded-lg border border-white/20 px-3 py-1.5 text-xs uppercase tracking-[0.14em] text-white/75 hover:border-white/35 hover:text-white disabled:opacity-40"
        >
          Clear selection ({selectedIds.size})
        </button>
        <button
          type="button"
          disabled={!selectedIds.size || busy}
          onClick={() => void bulkDelete(false)}
          className="rounded-lg border border-white/25 px-3 py-1.5 text-xs uppercase tracking-[0.14em] text-white/80 hover:border-white/40 hover:text-white disabled:opacity-40"
        >
          Delete unused selected
        </button>
        <button
          type="button"
          disabled={!selectedIds.size || busy}
          onClick={() => void bulkDelete(true)}
          className="rounded-lg border border-red-400/40 px-3 py-1.5 text-xs uppercase tracking-[0.14em] text-red-100/90 hover:border-red-300/60 disabled:opacity-40"
        >
          Unlink + delete selected
        </button>
        {actionMsg ? <p className="w-full text-xs text-white/55 sm:w-auto">{actionMsg}</p> : null}
      </div>

      {error ? <p className="mb-4 text-sm text-red-300">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-white/50">Loading…</p>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-6 text-sm text-white/55">
          <p>
            {brokenOnly
              ? "No broken previews detected for the current filters (yet). Scroll the grid so images can load, or clear the Broken filter."
              : "No media found for the current filters."}
          </p>
          {!brokenOnly ? (
            <p className="mt-2 text-xs text-white/40">
              Heroes and gallery videos count here — not only gallery images. Try clearing the video
              filter, switching source to <strong className="text-white/55">All sources</strong>, or
              open the project in{" "}
              <Link href="/admin/work" className="text-white/70 underline hover:text-white">
                Work CMS
              </Link>{" "}
              /{" "}
              <Link href="/admin/studio-cms" className="text-white/70 underline hover:text-white">
                Studio CMS
              </Link>
              .
            </p>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {visibleItems.map((item) => {
            const previewUrl = item.previewUrl;
            const videoSrc = item.keyFull ? item.previewUrl : "";
            const isVideo = item.kind === "VIDEO";
            const isYoutube = Boolean(item.providerId);
            const editProps = isExternalHref(item.editHref)
              ? { href: item.editHref, target: "_blank", rel: "noopener noreferrer" }
              : { href: item.editHref };
            const selected = selectedIds.has(item.id);
            const broken = brokenIds.has(item.id);
            const canSelect = isDeletableMediaId(item.id);

            return (
              <div
                key={item.id}
                className={`group relative flex flex-col overflow-hidden rounded-xl border bg-white/5 transition-colors ${
                  selected
                    ? "border-sky-400/50 bg-sky-500/10"
                    : broken
                      ? "border-red-400/35 hover:border-red-300/50"
                      : "border-white/10 hover:border-white/20 hover:bg-white/10"
                }`}
              >
                {canSelect ? (
                  <label className="absolute left-2 top-2 z-10 flex cursor-pointer items-center gap-1 rounded bg-black/55 px-1.5 py-1 text-[10px] uppercase tracking-wider text-white/85">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleSelected(item.id)}
                      className="h-3 w-3 accent-sky-400"
                    />
                    Select
                  </label>
                ) : null}
                {item.reviewHref ? (
                  <Link href={item.reviewHref} className="block">
                    <MediaThumb
                      previewUrl={previewUrl}
                      videoSrc={videoSrc}
                      isVideo={isVideo}
                      isYoutube={isYoutube}
                      alt={item.alt ?? ""}
                      onBroken={() => markBroken(item.id)}
                    />
                  </Link>
                ) : (
                  <div className="block">
                    <MediaThumb
                      previewUrl={previewUrl}
                      videoSrc={videoSrc}
                      isVideo={isVideo}
                      isYoutube={isYoutube}
                      alt={item.alt ?? ""}
                      onBroken={() => markBroken(item.id)}
                    />
                  </div>
                )}
                <div className="p-2">
                  <p className="truncate text-xs text-white/80">{item.projectTitle}</p>
                  <p className="truncate text-[10px] text-white/50">
                    {item.pillarSlug}/{item.projectSlug}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-white/40">{item.contextLabel}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-white/55">
                      {sourceLabel(item.source)}
                    </span>
                    {item.isHero ? (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-amber-100/90">
                        Hero
                      </span>
                    ) : null}
                    {broken ? (
                      <span className="rounded bg-red-500/25 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-red-100">
                        Broken
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.reviewHref ? (
                      <Link
                        href={item.reviewHref}
                        className="text-[10px] uppercase tracking-[0.2em] text-white/70 hover:text-white"
                      >
                        Review
                      </Link>
                    ) : null}
                    <Link
                      {...editProps}
                      className="text-[10px] uppercase tracking-[0.2em] text-white/50 hover:text-white/80"
                    >
                      Edit project
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MediaThumb({
  previewUrl,
  videoSrc,
  isVideo,
  isYoutube,
  alt,
  onBroken,
}: {
  previewUrl: string;
  videoSrc: string;
  isVideo: boolean;
  isYoutube: boolean;
  alt: string;
  onBroken?: () => void;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [previewUrl]);

  return (
    <div className="relative aspect-square overflow-hidden bg-black/40">
      {previewUrl && !failed ? (
        isVideo && !isYoutube && videoSrc ? (
          <>
            <video
              src={videoSrc}
              className="h-full w-full object-cover"
              muted
              playsInline
              preload="metadata"
              onError={() => {
                setFailed(true);
                onBroken?.();
              }}
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
              <svg className="h-10 w-10 text-white/90" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path d="M8 5v14l11-7z" />
              </svg>
            </div>
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- admin grid thumbs from R2 / YouTube
          <img
            src={previewUrl}
            alt=""
            title={alt || undefined}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
            onError={() => {
              setFailed(true);
              onBroken?.();
            }}
          />
        )
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center text-[10px] uppercase tracking-[0.16em] text-white/45">
          <span>{failed ? "Broken preview" : "No preview"}</span>
          {alt ? <span className="line-clamp-3 normal-case tracking-normal text-white/30">{alt}</span> : null}
        </div>
      )}
      {isVideo ? (
        <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] uppercase text-white/80">
          {isYoutube ? "YouTube" : "Video"}
        </span>
      ) : null}
    </div>
  );
}
