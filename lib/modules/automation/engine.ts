import type { Prisma, PrismaClient } from "@prisma/client";
import { loadAutomationConfig } from "./config";
import { workflowsForEvent, getWorkflow, type AutomationHandlerResult } from "./registry";
import type { BusinessEventEnvelope } from "./events/contracts";
import { parseBusinessEventEnvelope } from "./events/contracts";
import { validationError, notFoundError } from "@/lib/shared/errors/app-error";
import { createLogger } from "@/lib/shared/logging/logger";

export type AutomationDb = Pick<
  PrismaClient,
  | "domainOutbox"
  | "studioAutomationRun"
  | "studioNotification"
  | "studioLead"
  | "studioGallery"
  | "studioIntegrationDelivery"
  | "studioWebhookReplay"
  | "$transaction"
  | "$queryRaw"
  | "$executeRaw"
>;

function backoffMs(attempt: number) {
  const base = Math.min(60_000, 1_000 * 2 ** Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * 500);
  return base + jitter;
}

function categorize(err: unknown): { category: string; retryable: boolean } {
  if (err && typeof err === "object" && "retryable" in err) {
    const r = err as { retryable?: boolean; category?: string };
    return {
      category: r.category ?? "transient",
      retryable: Boolean(r.retryable),
    };
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  if (msg.includes("timeout") || msg.includes("transient") || msg.includes("network")) {
    return { category: "transient", retryable: true };
  }
  if (msg.includes("auth") || msg.includes("forbidden") || msg.includes("invalid")) {
    return { category: "permanent", retryable: false };
  }
  return { category: "provider_error", retryable: true };
}

async function claimEvent(db: AutomationDb, eventId: string, leaseSeconds: number) {
  const leaseUntil = new Date(Date.now() + leaseSeconds * 1000);
  // Claim PENDING or expired PROCESSING leases
  const updated = await db.domainOutbox.updateMany({
    where: {
      id: eventId,
      OR: [
        { status: "PENDING" },
        { status: "PROCESSING", leaseUntil: { lt: new Date() } },
        { status: "FAILED", nextAttemptAt: { lte: new Date() } },
      ],
    },
    data: {
      status: "PROCESSING",
      leaseUntil,
      attempts: { increment: 1 },
    },
  });
  return updated.count === 1;
}

export async function claimPendingEvents(db: AutomationDb, limit?: number) {
  const cfg = loadAutomationConfig();
  if (!cfg.enabled) return [] as string[];

  const take = limit ?? cfg.maxBatch;
  const now = new Date();
  const candidates = await db.domainOutbox.findMany({
    where: {
      OR: [
        { status: "PENDING", OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
        { status: "FAILED", nextAttemptAt: { lte: now } },
        { status: "PROCESSING", leaseUntil: { lt: now } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take,
    select: { id: true },
  });

  const claimed: string[] = [];
  for (const c of candidates) {
    if (await claimEvent(db, c.id, cfg.leaseSeconds)) claimed.push(c.id);
  }
  return claimed;
}

async function ensureRuns(db: AutomationDb, eventId: string, envelope: BusinessEventEnvelope) {
  const workflows = workflowsForEvent(envelope.eventType);
  const runs = [];
  for (const wf of workflows) {
    const idempotencyKey = `${eventId}:${wf.id}:v${wf.version}`;
    try {
      const run = await db.studioAutomationRun.create({
        data: {
          outboxEventId: eventId,
          workflowId: wf.id,
          workflowVersion: wf.version,
          status: "PENDING",
          maxAttempts: wf.maxAttempts,
          idempotencyKey,
          correlationId: envelope.correlationId,
        },
      });
      runs.push(run);
    } catch {
      const existing = await db.studioAutomationRun.findUnique({
        where: { idempotencyKey },
      });
      if (existing) runs.push(existing);
    }
  }
  return runs;
}

export async function executeAutomationRun(
  db: AutomationDb,
  runId: string,
  opts?: { forceTransientFailure?: boolean }
) {
  const run = await db.studioAutomationRun.findUnique({ where: { id: runId } });
  if (!run) throw notFoundError("Automation run not found");
  if (run.status === "SUCCEEDED") return run;

  const event = await db.domainOutbox.findUnique({ where: { id: run.outboxEventId } });
  if (!event) throw notFoundError("Outbox event not found");

  const wf = getWorkflow(run.workflowId);
  if (!wf) {
    return db.studioAutomationRun.update({
      where: { id: runId },
      data: {
        status: "DEAD_LETTER",
        lastErrorCategory: "unknown_workflow",
        completedAt: new Date(),
      },
    });
  }

  const envelope = parseBusinessEventEnvelope(event.payload);
  const leaseUntil = new Date(Date.now() + loadAutomationConfig().leaseSeconds * 1000);

  await db.studioAutomationRun.update({
    where: { id: runId },
    data: {
      status: "RUNNING",
      startedAt: run.startedAt ?? new Date(),
      attemptCount: { increment: 1 },
      leaseUntil,
    },
  });

  let result: AutomationHandlerResult;
  try {
    result = await wf.handler({
      db,
      eventId: event.id,
      envelope,
      runIdempotencyKey: run.idempotencyKey,
      forceTransientFailure: opts?.forceTransientFailure,
    });
  } catch (err) {
    const { category, retryable } = categorize(err);
    result = { ok: false, retryable, errorCategory: category };
  }

  const log = createLogger({
    module: "automation",
    correlationId: run.correlationId ?? undefined,
  });

  if (result.ok) {
    log.info("run.succeeded", {
      runId,
      workflowId: run.workflowId,
      eventId: event.id,
      outcome: "SUCCEEDED",
    });
    return db.studioAutomationRun.update({
      where: { id: runId },
      data: {
        status: "SUCCEEDED",
        completedAt: new Date(),
        resultMeta: (result.meta ?? {}) as Prisma.InputJsonValue,
        lastErrorCategory: null,
        nextRetryAt: null,
        leaseUntil: null,
      },
    });
  }

  const refreshed = await db.studioAutomationRun.findUniqueOrThrow({ where: { id: runId } });
  const retryable = result.retryable !== false;
  const exhausted = refreshed.attemptCount >= refreshed.maxAttempts || !retryable;

  if (exhausted) {
    return db.studioAutomationRun.update({
      where: { id: runId },
      data: {
        status: "DEAD_LETTER",
        lastErrorCategory: result.errorCategory ?? "exhausted",
        completedAt: new Date(),
        resultMeta: (result.meta ?? {}) as Prisma.InputJsonValue,
        leaseUntil: null,
      },
    });
  }

  return db.studioAutomationRun.update({
    where: { id: runId },
    data: {
      status: "RETRY_SCHEDULED",
      lastErrorCategory: result.errorCategory ?? "transient",
      nextRetryAt: new Date(Date.now() + backoffMs(refreshed.attemptCount)),
      resultMeta: (result.meta ?? {}) as Prisma.InputJsonValue,
      leaseUntil: null,
    },
  });
}

export async function processBusinessEvent(db: AutomationDb, eventId: string) {
  const cfg = loadAutomationConfig();
  if (!cfg.enabled) throw validationError("Automation is disabled");

  const event = await db.domainOutbox.findUnique({ where: { id: eventId } });
  if (!event) throw notFoundError("Outbox event not found");

  let envelope: BusinessEventEnvelope;
  try {
    envelope = parseBusinessEventEnvelope(event.payload);
  } catch {
    await db.domainOutbox.update({
      where: { id: eventId },
      data: { status: "DEAD", lastError: "invalid_payload", processedAt: new Date() },
    });
    return { eventId, ok: false, reason: "invalid_payload" };
  }

  const runs = await ensureRuns(db, eventId, envelope);
  const outcomes = [];
  for (const run of runs) {
    if (run.status === "SUCCEEDED") {
      outcomes.push(run);
      continue;
    }
    if (
      run.status === "RETRY_SCHEDULED" &&
      run.nextRetryAt &&
      run.nextRetryAt.getTime() > Date.now()
    ) {
      outcomes.push(run);
      continue;
    }
    outcomes.push(await executeAutomationRun(db, run.id));
  }

  const allDone = outcomes.every(
    (r) => r.status === "SUCCEEDED" || r.status === "DEAD_LETTER" || r.status === "CANCELLED"
  );
  const anyRetry = outcomes.some((r) => r.status === "RETRY_SCHEDULED");

  if (allDone) {
    await db.domainOutbox.update({
      where: { id: eventId },
      data: { status: "PROCESSED", processedAt: new Date(), leaseUntil: null, lastError: null },
    });
  } else if (anyRetry) {
    const next = outcomes
      .filter((r) => r.nextRetryAt)
      .map((r) => r.nextRetryAt!.getTime());
    await db.domainOutbox.update({
      where: { id: eventId },
      data: {
        status: "FAILED",
        nextAttemptAt: new Date(Math.min(...next, Date.now() + 5_000)),
        leaseUntil: null,
        lastError: "retry_scheduled",
      },
    });
  }

  return { eventId, ok: true, runs: outcomes };
}

export async function processAutomationBatch(db: AutomationDb, limit?: number) {
  const cfg = loadAutomationConfig();
  const log = createLogger({ module: "automation" });
  if (!cfg.enabled) {
    log.info("batch.skipped", { reason: "disabled" });
    return { enabled: false, claimed: 0, results: [] as unknown[] };
  }
  const claimed = await claimPendingEvents(db, limit);
  log.info("batch.claimed", { claimed: claimed.length, limit: limit ?? null });
  const results = [];
  for (const id of claimed) {
    results.push(await processBusinessEvent(db, id));
  }
  return { enabled: true, claimed: claimed.length, results };
}

export async function retryAutomationRun(db: AutomationDb, runId: string) {
  const run = await db.studioAutomationRun.findUnique({ where: { id: runId } });
  if (!run) throw notFoundError("Automation run not found");
  if (run.status === "SUCCEEDED") return run;
  if (run.status === "DEAD_LETTER" || run.status === "FAILED" || run.status === "RETRY_SCHEDULED") {
    await db.studioAutomationRun.update({
      where: { id: runId },
      data: { status: "PENDING", nextRetryAt: new Date(), lastErrorCategory: null },
    });
  }
  return executeAutomationRun(db, runId);
}

export async function getAutomationStatus(db: AutomationDb) {
  const [pendingEvents, processing, processed, failedEvents, runs] = await Promise.all([
    db.domainOutbox.count({ where: { status: "PENDING" } }),
    db.domainOutbox.count({ where: { status: "PROCESSING" } }),
    db.domainOutbox.count({ where: { status: "PROCESSED" } }),
    db.domainOutbox.count({ where: { status: "FAILED" } }),
    db.studioAutomationRun.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);
  const runCounts = Object.fromEntries(runs.map((r) => [r.status, r._count._all]));
  const { AUTOMATION_REGISTRY } = await import("./registry");
  return {
    events: { pendingEvents, processing, processed, failedEvents },
    runs: runCounts,
    registry: AUTOMATION_REGISTRY.map((w) => ({
      id: w.id,
      version: w.version,
      trigger: w.trigger,
      enabled: w.enabled,
      purpose: w.purpose,
    })),
    config: loadAutomationConfig(),
  };
}
