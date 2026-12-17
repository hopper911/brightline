"use client";

import { useState } from "react";

export function AutomationsProcessButton() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run() {
    if (busy) return;
    if (!window.confirm("Process a bounded batch of pending automation events?")) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/studio-automations/process", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ limit: 20 }),
      });
      const data = (await res.json()) as { ok?: boolean; claimed?: number; error?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error ?? "Process failed");
      } else {
        setMsg(`Claimed ${data.claimed ?? 0} event(s)`);
        window.location.reload();
      }
    } catch {
      setMsg("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        className="btn btn-ghost"
        disabled={busy}
        onClick={() => void run()}
      >
        {busy ? "Processing…" : "Process batch"}
      </button>
      {msg ? <p className="text-xs text-white/60">{msg}</p> : null}
    </div>
  );
}
