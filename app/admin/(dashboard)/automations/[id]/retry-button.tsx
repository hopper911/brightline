"use client";

import { useState } from "react";

export function RetryAutomationButton({ runId }: { runId: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function retry() {
    if (busy) return;
    if (!window.confirm("Retry this failed automation run?")) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/studio-automations/runs/${runId}/retry`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { ok?: boolean; status?: string; error?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error ?? "Retry failed");
      } else {
        setMsg(`Status: ${data.status ?? "updated"}`);
        window.location.reload();
      }
    } catch {
      setMsg("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void retry()}>
        {busy ? "Retrying…" : "Retry execution"}
      </button>
      {msg ? <p className="mt-2 text-xs text-white/60">{msg}</p> : null}
    </div>
  );
}
