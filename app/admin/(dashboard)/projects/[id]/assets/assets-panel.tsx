"use client";

import { useCallback, useEffect, useState } from "react";

type AssetRow = {
  id: string;
  filename: string;
  processingStatus: string;
  width: number | null;
  height: number | null;
  byteSize: number | null;
  mimeType: string | null;
  createdAt: string;
  urlThumb: string | null;
  derivatives: Array<{ kind: string; width: number | null; height: number | null }>;
};

export default function ProjectAssetsPanel({ projectId }: { projectId: string }) {
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(
        `/api/admin/studio-projects/${projectId}/assets?${params}`,
        { credentials: "include" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        assets?: AssetRow[];
        counts?: Record<string, number>;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Failed to load assets.");
        setAssets([]);
        return;
      }
      setAssets(data.assets ?? []);
      setCounts(data.counts ?? {});
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  }, [projectId, status, q]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
        >
          <option value="">All statuses</option>
          {["PENDING", "UPLOADING", "UPLOADED", "PROCESSING", "READY", "FAILED"].map(
            (s) => (
              <option key={s} value={s}>
                {s}
                {counts[s] != null ? ` (${counts[s]})` : ""}
              </option>
            )
          )}
        </select>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search filename"
          className="min-w-[200px] flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white"
        />
        <button type="button" className="btn btn-ghost" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      <p className="text-sm text-white/50">
        Ingest via CLI:{" "}
        <code className="text-white/70">
          npm run studio-os:ingest -- --project {projectId} --source
          &lt;export-dir&gt; --dry-run
        </code>
        . Storage defaults to local{" "}
        <code className="text-white/70">.studio-os-local-storage</code> (production
        R2/Spaces writes blocked).
      </p>

      {error ? (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-white/50">Loading assets…</p>
      ) : assets.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-white/5 px-6 py-10 text-sm text-white/55">
          No assets yet. Export from Lightroom into a project folder, then run the
          ingest CLI against this project id.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((a) => (
            <li
              key={a.id}
              className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/80"
            >
              <div className="aspect-[4/3] overflow-hidden rounded-xl bg-black/40">
                {a.urlThumb?.startsWith("local://") || !a.urlThumb ? (
                  <div className="flex h-full items-center justify-center text-xs text-white/40">
                    {a.processingStatus}
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.urlThumb}
                    alt={a.filename}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <p className="mt-3 truncate font-medium text-white">{a.filename}</p>
              <p className="mt-1 text-xs uppercase tracking-[0.2em] text-white/45">
                {a.processingStatus}
              </p>
              <p className="mt-2 text-xs text-white/50">
                {a.width && a.height ? `${a.width}×${a.height}` : "—"}
                {a.byteSize != null ? ` · ${(a.byteSize / 1024).toFixed(0)} KB` : ""}
              </p>
              <p className="mt-1 text-xs text-white/40">
                {new Date(a.createdAt).toLocaleString()}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
