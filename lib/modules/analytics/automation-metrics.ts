import type { PrismaClient } from "@prisma/client";
import { collectAutomationMetrics } from "@/lib/modules/automation/metrics";
import { safePercent } from "./date-ranges";

export type AutomationAnalytics = Awaited<ReturnType<typeof collectAutomationMetrics>> & {
  successRate: number | null;
  byWorkflow: Array<{ workflowId: string; succeeded: number; failed: number; deadLetter: number }>;
  oldestPendingEventAt: string | null;
  staleProcessingLeases: number;
  deadLetterNeedingAttention: number;
  notes: string[];
};

export async function computeAutomationAnalytics(
  db: Pick<
    PrismaClient,
    "domainOutbox" | "studioAutomationRun"
  >
): Promise<AutomationAnalytics> {
  const base = await collectAutomationMetrics(db);

  const [byWorkflowRaw, oldestPending, staleProcessing, deadLetter] = await Promise.all([
    db.studioAutomationRun.groupBy({
      by: ["workflowId", "status"],
      _count: { _all: true },
    }),
    db.domainOutbox.findFirst({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    db.domainOutbox.count({
      where: {
        status: "PROCESSING",
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
      },
    }),
    db.studioAutomationRun.count({ where: { status: "DEAD_LETTER" } }),
  ]);

  const map = new Map<
    string,
    { workflowId: string; succeeded: number; failed: number; deadLetter: number }
  >();
  for (const row of byWorkflowRaw) {
    const cur = map.get(row.workflowId) ?? {
      workflowId: row.workflowId,
      succeeded: 0,
      failed: 0,
      deadLetter: 0,
    };
    if (row.status === "SUCCEEDED") cur.succeeded += row._count._all;
    if (row.status === "FAILED") cur.failed += row._count._all;
    if (row.status === "DEAD_LETTER") cur.deadLetter += row._count._all;
    map.set(row.workflowId, cur);
  }

  const terminal =
    base.runs.succeeded + base.runs.failed + base.runs.deadLetter;

  return {
    ...base,
    successRate: safePercent(base.runs.succeeded, terminal),
    byWorkflow: [...map.values()],
    oldestPendingEventAt: oldestPending?.createdAt.toISOString() ?? null,
    staleProcessingLeases: staleProcessing,
    deadLetterNeedingAttention: deadLetter,
    notes: [
      "One event may produce multiple workflow runs — event totals ≠ run totals",
      "Mock adapter success is not live external delivery verification",
      "Analytics is read-only — retries stay in automation control center",
    ],
  };
}
