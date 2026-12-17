"use client";

import { useState } from "react";

export function AnalyticsExportButton({
  domain,
  preset,
}: {
  domain: string;
  preset: string;
}) {
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/studio-analytics/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain, preset }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(data.error ?? "Export failed");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `studio-os-${domain}-analytics.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run()}>
      {busy ? "Exporting…" : `Export ${domain} CSV`}
    </button>
  );
}
