import type { PrismaClient } from "@prisma/client";

/** Day 9 operational counters — suitable as Day 10 BI inputs (dev/synthetic). */
export async function collectAutomationMetrics(
  db: Pick<PrismaClient, "domainOutbox" | "studioAutomationRun">
) {
  const [
    totalEvents,
    pendingEvents,
    processedEvents,
    failedEvents,
    processingEvents,
    totalRuns,
    succeeded,
    failed,
    retryScheduled,
    deadLetter,
  ] = await Promise.all([
    db.domainOutbox.count(),
    db.domainOutbox.count({ where: { status: "PENDING" } }),
    db.domainOutbox.count({ where: { status: "PROCESSED" } }),
    db.domainOutbox.count({ where: { status: "FAILED" } }),
    db.domainOutbox.count({ where: { status: "PROCESSING" } }),
    db.studioAutomationRun.count(),
    db.studioAutomationRun.count({ where: { status: "SUCCEEDED" } }),
    db.studioAutomationRun.count({ where: { status: "FAILED" } }),
    db.studioAutomationRun.count({ where: { status: "RETRY_SCHEDULED" } }),
    db.studioAutomationRun.count({ where: { status: "DEAD_LETTER" } }),
  ]);

  const completed = await db.studioAutomationRun.findMany({
    where: { startedAt: { not: null }, completedAt: { not: null } },
    select: { startedAt: true, completedAt: true, createdAt: true },
    take: 200,
    orderBy: { completedAt: "desc" },
  });

  const durations = completed
    .map((r) =>
      r.startedAt && r.completedAt
        ? r.completedAt.getTime() - r.startedAt.getTime()
        : null
    )
    .filter((n): n is number => n !== null && n >= 0);

  const avgExecutionMs =
    durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : null;

  return {
    source: "studio-os-dev" as const,
    syntheticCapable: true,
    events: {
      total: totalEvents,
      pending: pendingEvents,
      processed: processedEvents,
      failed: failedEvents,
      processing: processingEvents,
    },
    runs: {
      total: totalRuns,
      succeeded,
      failed,
      retryScheduled,
      deadLetter,
    },
    avgExecutionMs,
    sampledCompletedRuns: durations.length,
  };
}
