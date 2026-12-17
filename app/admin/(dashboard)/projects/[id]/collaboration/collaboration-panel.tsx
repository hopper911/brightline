"use client";

import { useCallback, useEffect, useState } from "react";

type GalleryRow = {
  id: string;
  title: string;
  status: string;
  revision: number;
  accessCode: string | null;
  _count?: { media: number };
};

type DeliveryRow = {
  id: string;
  title: string;
  status: string;
  accessToken: string;
  galleryRevision: number | null;
  _count?: { items: number };
};

type InvoiceRow = {
  id: string;
  invoiceNumber: number;
  status: string;
  total: string;
  pdfStorageKey: string | null;
};

export default function CollaborationPanel({ projectId }: { projectId: string }) {
  const [galleries, setGalleries] = useState<GalleryRow[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [readyIds, setReadyIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    const [gRes, dRes, iRes, aRes] = await Promise.all([
      fetch(`/api/admin/studio-projects/${projectId}/galleries`),
      fetch(`/api/admin/studio-projects/${projectId}/delivery`),
      fetch(`/api/admin/studio-projects/${projectId}/invoice`),
      fetch(`/api/admin/studio-projects/${projectId}/assets?status=READY`),
    ]);
    const gData = (await gRes.json()) as { ok?: boolean; galleries?: GalleryRow[]; error?: string };
    const dData = (await dRes.json()) as { ok?: boolean; packages?: DeliveryRow[]; error?: string };
    const iData = (await iRes.json()) as { ok?: boolean; invoices?: InvoiceRow[]; error?: string };
    const aData = (await aRes.json()) as {
      ok?: boolean;
      assets?: { id: string }[];
      error?: string;
    };
    if (!gRes.ok || !gData.ok) {
      setError(gData.error ?? "Failed to load galleries.");
      return;
    }
    setGalleries(gData.galleries ?? []);
    setDeliveries(dData.packages ?? []);
    setInvoices(iData.invoices ?? []);
    setReadyIds((aData.assets ?? []).map((a) => a.id));
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function postJson(url: string, body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; gallery?: GalleryRow };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Action failed.");
        return null;
      }
      setMessage("OK");
      await refresh();
      return data;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-10">
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-300/80">{message}</p> : null}

      <section className="space-y-3 border border-white/10 p-4">
        <h2 className="text-lg text-white">Galleries</h2>
        <button
          type="button"
          disabled={busy || readyIds.length === 0}
          className="border border-white/25 px-3 py-2 text-sm text-white/80 disabled:opacity-40"
          onClick={() =>
            void postJson(`/api/admin/studio-projects/${projectId}/galleries`, {
              title: "Proof gallery",
              mediaIds: readyIds.slice(0, 25),
            })
          }
        >
          Create proof gallery from READY assets
        </button>
        <ul className="space-y-2 text-sm text-white/70">
          {galleries.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3 border-t border-white/5 py-2">
              <span>
                {g.title} · {g.status} · r{g.revision} · {g._count?.media ?? "?"} media
                {g.accessCode ? ` · code ${g.accessCode}` : ""}
              </span>
              {g.status === "DRAFT" || g.status === "READY_TO_SEND" ? (
                <button
                  type="button"
                  disabled={busy}
                  className="text-xs underline"
                  onClick={() =>
                    void postJson(
                      `/api/admin/studio-projects/${projectId}/galleries/${g.id}/publish`,
                      { action: "publish" }
                    )
                  }
                >
                  Publish
                </button>
              ) : null}
              {g.status === "SELECTIONS_RECEIVED" ? (
                <button
                  type="button"
                  disabled={busy}
                  className="text-xs underline"
                  onClick={() =>
                    void postJson(
                      `/api/admin/studio-projects/${projectId}/galleries/${g.id}/publish`,
                      {
                        action: "decide",
                        decision: "APPROVED",
                        expectedRevision: g.revision,
                      }
                    )
                  }
                >
                  Approve selections
                </button>
              ) : null}
              {g.accessCode ? (
                <a
                  className="text-xs text-white/50 underline"
                  href={`/client/studio/${g.accessCode}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Client link
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3 border border-white/10 p-4">
        <h2 className="text-lg text-white">Delivery</h2>
        <ul className="space-y-2 text-sm text-white/70">
          {galleries
            .filter((g) => g.status === "FINALIZED")
            .map((g) => (
              <li key={`del-${g.id}`}>
                <button
                  type="button"
                  disabled={busy}
                  className="border border-white/25 px-3 py-2 text-sm disabled:opacity-40"
                  onClick={() =>
                    void postJson(`/api/admin/studio-projects/${projectId}/delivery`, {
                      galleryId: g.id,
                      expectedRevision: g.revision,
                    })
                  }
                >
                  Prepare delivery from {g.title}
                </button>
              </li>
            ))}
          {deliveries.map((d) => (
            <li key={d.id} className="flex flex-wrap gap-3 border-t border-white/5 py-2">
              <span>
                {d.title} · {d.status} · {d._count?.items ?? "?"} items
              </span>
              {d.status !== "PUBLISHED" ? (
                <button
                  type="button"
                  disabled={busy}
                  className="text-xs underline"
                  onClick={() =>
                    void postJson(`/api/admin/studio-projects/${projectId}/delivery`, {
                      action: "publish",
                      packageId: d.id,
                    })
                  }
                >
                  Publish
                </button>
              ) : (
                <a
                  className="text-xs underline text-white/50"
                  href={`/api/client/studio-delivery/${d.accessToken}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Manifest
                </a>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3 border border-white/10 p-4">
        <h2 className="text-lg text-white">Invoice (TEST — no Stripe)</h2>
        <button
          type="button"
          disabled={busy}
          className="border border-white/25 px-3 py-2 text-sm text-white/80 disabled:opacity-40"
          onClick={() =>
            void postJson(`/api/admin/studio-projects/${projectId}/invoice`, {
              action: "draft",
            })
          }
        >
          Prepare draft invoice
        </button>
        <ul className="space-y-2 text-sm text-white/70">
          {invoices.map((inv) => (
            <li key={inv.id} className="flex flex-wrap gap-3 border-t border-white/5 py-2">
              <span>
                #{inv.invoiceNumber} · {inv.status} · {String(inv.total)}
                {inv.pdfStorageKey ? " · PDF" : ""}
              </span>
              {inv.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={busy}
                  className="text-xs underline"
                  onClick={() =>
                    void postJson(`/api/admin/studio-projects/${projectId}/invoice`, {
                      action: "issue",
                      invoiceId: inv.id,
                    })
                  }
                >
                  Issue TEST
                </button>
              ) : null}
              <button
                type="button"
                disabled={busy}
                className="text-xs underline"
                onClick={() =>
                  void postJson(`/api/admin/studio-projects/${projectId}/invoice`, {
                    action: "pdf",
                    invoiceId: inv.id,
                  })
                }
              >
                Write TEST PDF
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
