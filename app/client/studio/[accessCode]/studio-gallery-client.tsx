"use client";

import { useCallback, useEffect, useState } from "react";

type MediaRow = {
  mediaId: string;
  selectionState: string | null;
  feedback: string | null;
  filename: string;
  thumbKey?: string | null;
};

type GalleryPayload = {
  id: string;
  title: string;
  status: string;
  revision: number;
  projectTitle: string;
  selectionsSubmittedAt: string | null;
  media: MediaRow[];
};

export default function StudioGalleryClient({ accessCode }: { accessCode: string }) {
  const [gallery, setGallery] = useState<GalleryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setError(null);
    const sessionRes = await fetch("/api/client/studio-gallery/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode }),
    });
    const sessionData = (await sessionRes.json()) as { ok?: boolean; error?: string };
    if (!sessionRes.ok || !sessionData.ok) {
      setError(sessionData.error ?? "Unable to open gallery.");
      return;
    }

    const res = await fetch("/api/client/studio-gallery");
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      gallery?: GalleryPayload;
    };
    if (!res.ok || !data.ok || !data.gallery) {
      setError(data.error ?? "Unable to load gallery.");
      return;
    }
    setGallery(data.gallery);
    const next: Record<string, boolean> = {};
    for (const m of data.gallery.media) {
      next[m.mediaId] = m.selectionState === "selected";
    }
    setSelected(next);
  }, [accessCode]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(submit: boolean) {
    if (!gallery) return;
    setBusy(true);
    setError(null);
    try {
      const selections = gallery.media.map((m) => ({
        mediaId: m.mediaId,
        selected: Boolean(selected[m.mediaId]),
      }));
      const res = await fetch("/api/client/studio-gallery/selection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selections,
          submit,
          galleryFeedback: feedback || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Save failed.");
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (error && !gallery) {
    return <p className="text-sm text-red-300">{error}</p>;
  }
  if (!gallery) {
    return <p className="text-sm text-white/50">Opening gallery…</p>;
  }

  const submitted = Boolean(gallery.selectionsSubmittedAt);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl text-white">{gallery.title}</h2>
        <p className="text-sm text-white/50">
          {gallery.projectTitle} · rev {gallery.revision} · {gallery.status}
        </p>
      </div>

      {error ? <p className="text-sm text-red-300">{error}</p> : null}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {gallery.media.map((m) => (
          <li key={m.mediaId} className="border border-white/10 bg-black/40 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/client/studio-gallery/media/${m.mediaId}?variant=thumb`}
              alt={m.filename}
              className="aspect-[4/3] w-full object-cover"
            />
            <label className="mt-3 flex items-center gap-2 text-sm text-white/80">
              <input
                type="checkbox"
                checked={Boolean(selected[m.mediaId])}
                disabled={submitted || busy}
                onChange={(e) =>
                  setSelected((prev) => ({ ...prev, [m.mediaId]: e.target.checked }))
                }
              />
              Select
            </label>
            <p className="mt-1 truncate text-xs text-white/40">{m.filename}</p>
          </li>
        ))}
      </ul>

      <div className="space-y-3 border border-white/10 p-4">
        <label className="block text-sm text-white/70">
          Gallery feedback
          <textarea
            className="mt-2 w-full border border-white/15 bg-black/50 p-3 text-sm text-white"
            rows={3}
            value={feedback}
            disabled={submitted || busy}
            onChange={(e) => setFeedback(e.target.value)}
            maxLength={4000}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy || submitted}
            onClick={() => void save(false)}
            className="border border-white/25 px-4 py-2 text-sm text-white/80 disabled:opacity-40"
          >
            Save draft
          </button>
          <button
            type="button"
            disabled={busy || submitted}
            onClick={() => void save(true)}
            className="bg-white px-4 py-2 text-sm text-black disabled:opacity-40"
          >
            Submit selections
          </button>
        </div>
        {submitted ? (
          <p className="text-xs text-emerald-300/80">Selections submitted. Thank you.</p>
        ) : null}
      </div>
    </div>
  );
}
