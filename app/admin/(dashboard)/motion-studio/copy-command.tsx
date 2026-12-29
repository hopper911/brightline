"use client";

import { useRef, useState } from "react";

export function CopyCommand({ label, command }: { label: string; command: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const codeRef = useRef<HTMLElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setState("copied");
    } catch {
      const selection = window.getSelection();
      let copied = false;
      if (codeRef.current && selection) {
        const range = document.createRange();
        range.selectNodeContents(codeRef.current);
        selection.removeAllRanges();
        selection.addRange(range);
        copied = document.execCommand("copy");
        if (copied) selection.removeAllRanges();
      }
      // Otherwise the command stays selected for a manual copy.
      setState(copied ? "copied" : "failed");
    }
    window.setTimeout(() => setState("idle"), 2000);
  }

  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-[0.65rem] uppercase tracking-[0.2em] text-white/45">{label}</p>
      <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 py-1.5 pr-1.5 pl-3">
        <code ref={codeRef} className="min-w-0 flex-1 break-words font-mono text-xs text-white/80">
          {command}
        </code>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label} command`}
          className="shrink-0 rounded-md border border-white/15 px-2.5 py-1 text-xs text-white/70 transition hover:border-white/30 hover:text-white"
        >
          {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy"}
        </button>
      </div>
    </div>
  );
}
