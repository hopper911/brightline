"use client";

import { useCallback, useEffect, useState } from "react";

type AiExecution = {
  id: string;
  taskType: string;
  status: string;
  reviewStatus: string;
  provider: string;
  model: string | null;
  resultJson: unknown;
  createdAt: string;
};

type ConvertPrefill = {
  projectTitle?: string;
  location?: string;
  workflowTemplate?: string;
};

export default function AiAssistPanel({
  leadId,
  onConvertPrefill,
}: {
  leadId: string;
  onConvertPrefill?: (prefill: ConvertPrefill) => void;
}) {
  const [executions, setExecutions] = useState<AiExecution[]>([]);
  const [config, setConfig] = useState<{
    enabled: boolean;
    provider: string;
    simulated: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const latestAnalysis = executions.find(
    (e) => e.taskType === "INQUIRY_ANALYSIS" && e.status === "SUCCEEDED"
  );
  const latestBrief = executions.find(
    (e) => e.taskType === "PROJECT_BRIEF" && e.status === "SUCCEEDED"
  );

  const refresh = useCallback(async () => {
    setError(null);
    const res = await fetch(`/api/admin/studio-leads/${leadId}/ai`, {
      credentials: "include",
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      executions?: AiExecution[];
      config?: { enabled: boolean; provider: string; simulated: boolean };
    };
    if (!res.ok || !data.ok) {
      setError(data.error ?? "Failed to load AI panel.");
      return;
    }
    setExecutions(data.executions ?? []);
    setConfig(data.config ?? null);
  }, [leadId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/studio-leads/${leadId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        simulated?: boolean;
        convertPrefill?: ConvertPrefill | null;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "AI action failed.");
        return;
      }
      if (data.simulated) setMessage("Simulated AI (mock provider)");
      else setMessage("OK");
      if (data.convertPrefill && onConvertPrefill) {
        onConvertPrefill(data.convertPrefill);
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const analysis = (latestAnalysis?.resultJson ?? null) as Record<
    string,
    unknown
  > | null;
  const brief = (latestBrief?.resultJson ?? null) as Record<string, unknown> | null;

  return (
    <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
      <p className="text-xs uppercase tracking-[0.2em] text-white/50">
        AI-assisted analysis
      </p>
      <p className="mt-2 text-sm text-white/65">
        Recommendations only — never auto-qualifies or converts. All AI content
        requires human review.
      </p>

      {config?.simulated || config?.provider === "mock" ? (
        <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          Simulated AI (mock provider) — not live model output.
        </p>
      ) : null}
      {config && !config.enabled ? (
        <p className="mt-3 text-xs text-white/45">
          Studio AI disabled. Set STUDIO_OS_AI_ENABLED=1 with provider=mock to
          enable locally.
        </p>
      ) : null}

      {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-300/80">{message}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || config?.enabled === false}
          onClick={() => void post({ action: "analyze" })}
        >
          Analyze inquiry
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy || config?.enabled === false}
          onClick={() =>
            void post({
              action: "analyze",
              forceRegenerate: true,
            })
          }
        >
          Regenerate
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy || config?.enabled === false}
          onClick={() =>
            void post({
              action: "brief",
              analysisExecutionId: latestAnalysis?.id,
            })
          }
        >
          Generate brief
        </button>
      </div>

      {analysis ? (
        <div className="mt-6 space-y-4 text-sm text-white/75">
          <section>
            <p className="text-xs uppercase tracking-[0.2em] text-white/45">
              Inquiry summary
            </p>
            <p className="mt-1">{String(analysis.inquirySummary ?? "")}</p>
          </section>
          <section>
            <p className="text-xs uppercase tracking-[0.2em] text-white/45">
              Extracted requirements
            </p>
            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
              {JSON.stringify(analysis.extracted ?? {}, null, 2)}
            </pre>
          </section>
          <section>
            <p className="text-xs uppercase tracking-[0.2em] text-white/45">
              Missing information
            </p>
            <ul className="mt-1 list-disc pl-5">
              {Array.isArray(analysis.missingInformation)
                ? (analysis.missingInformation as string[]).map((m) => (
                    <li key={m}>{m}</li>
                  ))
                : null}
            </ul>
          </section>
          <section>
            <p className="text-xs uppercase tracking-[0.2em] text-white/45">
              Qualification assistance
            </p>
            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
              {JSON.stringify(analysis.qualificationAssist ?? {}, null, 2)}
            </pre>
          </section>
          {latestAnalysis && latestAnalysis.reviewStatus === "PENDING_REVIEW" ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  void post({
                    action: "review",
                    executionId: latestAnalysis.id,
                    decision: "accept",
                    acceptedFieldKeys: ["serviceType", "notesAppend"],
                  })
                }
              >
                Accept selected fields
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() =>
                  void post({
                    action: "review",
                    executionId: latestAnalysis.id,
                    decision: "reject",
                  })
                }
              >
                Reject
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 text-sm text-white/45">No analysis yet.</p>
      )}

      {brief ? (
        <div className="mt-6 space-y-2 text-sm text-white/75">
          <p className="text-xs uppercase tracking-[0.2em] text-white/45">
            Project brief (AI-generated)
          </p>
          <p className="font-medium text-white">{String(brief.projectTitle ?? "")}</p>
          <p>{String(brief.projectSummary ?? "")}</p>
          {latestBrief && latestBrief.reviewStatus === "PENDING_REVIEW" ? (
            <button
              type="button"
              className="btn btn-primary mt-2"
              disabled={busy}
              onClick={() =>
                void post({
                  action: "review",
                  executionId: latestBrief.id,
                  decision: "accept",
                  acceptedFieldKeys: [
                    "serviceType",
                    "notesAppend",
                    "projectTitle",
                    "location",
                    "workflowTemplate",
                  ],
                })
              }
            >
              Accept brief prefills
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6">
        <p className="text-xs uppercase tracking-[0.2em] text-white/45">
          Execution history
        </p>
        <ul className="mt-2 space-y-1 text-xs text-white/50">
          {executions.slice(0, 8).map((e) => (
            <li key={e.id}>
              {e.taskType} · {e.status} · {e.reviewStatus} · {e.provider} ·{" "}
              {new Date(e.createdAt).toLocaleString()}
            </li>
          ))}
          {executions.length === 0 ? <li>None</li> : null}
        </ul>
      </div>
    </div>
  );
}
