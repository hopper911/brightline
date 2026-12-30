import { createHash } from "node:crypto";
import { Prisma, type PrismaClient, type StudioAiTaskType } from "@prisma/client";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireWrite, requireRead, canWriteResource } from "@/lib/shared/authz/roles";
import {
  notFoundError,
  validationError,
  authorizationError,
} from "@/lib/shared/errors/app-error";
import { loadStudioAiConfig, studioAiIsUsable } from "./config";
import { prepareInquiryContext } from "./context";
import { resolveStudioAiProvider } from "./providers";
import { parseInquiryAnalysis } from "./contracts/inquiry-analysis";
import { parseProjectBrief } from "./contracts/project-brief";
import {
  PROMPT_INQUIRY_ANALYSIS_V1,
  PROMPT_PROJECT_BRIEF_V1,
} from "./prompts/registry";
import { recordAiActivity } from "./activity";
import { applyAcceptedFields, ACCEPTED_FIELD_ALLOWLIST } from "./review";
import { publishBusinessEvent } from "@/lib/modules/automation/events/publish";

export type StudioAiDb = Pick<
  PrismaClient,
  | "studioLead"
  | "studioAiExecution"
  | "studioNotification"
  | "domainOutbox"
  | "$transaction"
>;

function fingerprint(source: string, taskType: string, promptId: string, promptVersion: number) {
  return createHash("sha256")
    .update(`${taskType}|${promptId}|v${promptVersion}|${source}`)
    .digest("hex")
    .slice(0, 40);
}

function estimateCost(
  promptTokens: number | null,
  completionTokens: number | null
): Prisma.Decimal | null {
  const cfg = loadStudioAiConfig();
  if (
    cfg.inputTokenPriceUsd == null ||
    cfg.outputTokenPriceUsd == null ||
    promptTokens == null ||
    completionTokens == null
  ) {
    return null;
  }
  const usd =
    (promptTokens / 1000) * cfg.inputTokenPriceUsd +
    (completionTokens / 1000) * cfg.outputTokenPriceUsd;
  return new Prisma.Decimal(usd.toFixed(6));
}

async function assertDailyBudget(db: StudioAiDb) {
  const cfg = loadStudioAiConfig();
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const count = await db.studioAiExecution.count({
    where: { createdAt: { gte: start } },
  });
  if (count >= cfg.maxRequestsPerDay) {
    throw validationError("Studio AI daily request budget exhausted");
  }
}

function mapErrorCategory(err: unknown): string {
  if (!(err instanceof Error)) return "unknown";
  const msg = err.message.toLowerCase();
  if (msg.includes("disabled")) return "disabled";
  if (msg.includes("timeout")) return "timeout";
  if (msg.includes("budget")) return "budget";
  if (msg.includes("unauthorized") || msg.includes("authorization")) return "authorization";
  if (msg.includes("rate")) return "rate_limit";
  if (msg.includes("not authorized") || msg.includes("live openai")) return "live_blocked";
  if (msg.includes("zod") || msg.includes("invalid") || msg.includes("parse")) {
    return "invalid_output";
  }
  return "provider_error";
}

async function loadLead(db: StudioAiDb, leadId: string) {
  const lead = await db.studioLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFoundError("Lead not found");
  return lead;
}

export async function listLeadAIExecutions(
  db: StudioAiDb,
  actor: AuthzActor,
  leadId: string,
  take = 20
) {
  requireRead(actor, { type: "lead", id: leadId });
  await loadLead(db, leadId);
  return db.studioAiExecution.findMany({
    where: { leadId },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(take, 1), 50),
  });
}

export async function getAIExecution(db: StudioAiDb, actor: AuthzActor, executionId: string) {
  requireRead(actor, { type: "lead" });
  const row = await db.studioAiExecution.findUnique({ where: { id: executionId } });
  if (!row) throw notFoundError("AI execution not found");
  return row;
}

export async function analyzeLead(
  db: StudioAiDb,
  actor: AuthzActor,
  input: {
    leadId: string;
    forceRegenerate?: boolean;
    correlationId?: string;
    evalCaseId?: string;
  }
) {
  requireWrite(actor, { type: "lead", id: input.leadId });
  const cfg = loadStudioAiConfig();
  if (!studioAiIsUsable(cfg)) {
    throw validationError("Studio AI is disabled");
  }

  const lead = await loadLead(db, input.leadId);
  const ctx = prepareInquiryContext(lead);
  const prompt = PROMPT_INQUIRY_ANALYSIS_V1;
  const fp = fingerprint(ctx.fingerprintSource, "INQUIRY_ANALYSIS", prompt.id, prompt.version);

  if (!input.forceRegenerate) {
    const existing = await db.studioAiExecution.findFirst({
      where: {
        leadId: lead.id,
        taskType: "INQUIRY_ANALYSIS",
        inputFingerprint: fp,
        status: "SUCCEEDED",
        reviewStatus: "PENDING_REVIEW",
      },
      orderBy: { createdAt: "desc" },
    });
    if (existing) return existing;
  } else {
    await db.studioAiExecution.updateMany({
      where: {
        leadId: lead.id,
        taskType: "INQUIRY_ANALYSIS",
        reviewStatus: "PENDING_REVIEW",
      },
      data: { reviewStatus: "SUPERSEDED" },
    });
  }

  await assertDailyBudget(db);

  const pending = await db.studioAiExecution.create({
    data: {
      leadId: lead.id,
      taskType: "INQUIRY_ANALYSIS",
      provider: cfg.provider,
      model: cfg.provider === "mock" ? "mock-deterministic-v1" : cfg.model,
      promptId: prompt.id,
      promptVersion: prompt.version,
      schemaVersion: 1,
      inputFingerprint: fp,
      status: "PENDING",
      reviewStatus: "PENDING_REVIEW",
      actorId: actor.subjectId ?? actor.role,
      correlationId: input.correlationId ?? null,
    },
  });

  await recordAiActivity(db, {
    leadId: lead.id,
    executionId: pending.id,
    eventType: "ai.analysis_requested",
    actor: actor.subjectId ?? actor.role,
    correlationId: input.correlationId,
  });

  await db.studioAiExecution.update({
    where: { id: pending.id },
    data: { status: "RUNNING" },
  });

  // Provider call outside of DB transaction
  const provider = resolveStudioAiProvider(cfg);
  try {
    const result = await provider.analyzeInquiry(ctx, { evalCaseId: input.evalCaseId });
    parseInquiryAnalysis(result.output); // application-level re-validate

    const saved = await db.studioAiExecution.update({
      where: { id: pending.id },
      data: {
        status: "SUCCEEDED",
        resultJson: result.output as unknown as Prisma.InputJsonValue,
        model: result.model,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        latencyMs: result.latencyMs,
        costEstimateUsd: estimateCost(result.promptTokens, result.completionTokens),
        completedAt: new Date(),
      },
    });

    await recordAiActivity(db, {
      leadId: lead.id,
      executionId: saved.id,
      eventType: "ai.analysis_completed",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
      meta: { provider: cfg.provider, simulated: cfg.provider === "mock" },
    });

    await publishBusinessEvent(db, {
      eventType: "ai.analysis_completed",
      entityType: "StudioAiExecution",
      entityId: saved.id,
      idempotencyKey: `ai.analysis_completed:${saved.id}`,
      producingModule: "studio_ai.analyze",
      correlationId: input.correlationId,
      payload: {
        leadId: lead.id,
        provider: cfg.provider,
        simulated: cfg.provider === "mock",
      },
    });

    return saved;
  } catch (err) {
    const failed = await db.studioAiExecution.update({
      where: { id: pending.id },
      data: {
        status: "FAILED",
        errorCategory: mapErrorCategory(err),
        completedAt: new Date(),
      },
    });
    await recordAiActivity(db, {
      leadId: lead.id,
      executionId: failed.id,
      eventType: "ai.analysis_failed",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
      meta: { errorCategory: failed.errorCategory },
    });
    throw err;
  }
}

export async function generateProjectBrief(
  db: StudioAiDb,
  actor: AuthzActor,
  input: {
    leadId: string;
    forceRegenerate?: boolean;
    correlationId?: string;
    analysisExecutionId?: string;
  }
) {
  requireWrite(actor, { type: "lead", id: input.leadId });
  const cfg = loadStudioAiConfig();
  if (!studioAiIsUsable(cfg)) {
    throw validationError("Studio AI is disabled");
  }

  const lead = await loadLead(db, input.leadId);
  const ctx = prepareInquiryContext(lead);
  const prompt = PROMPT_PROJECT_BRIEF_V1;
  const fp = fingerprint(ctx.fingerprintSource, "PROJECT_BRIEF", prompt.id, prompt.version);

  if (!input.forceRegenerate) {
    const existing = await db.studioAiExecution.findFirst({
      where: {
        leadId: lead.id,
        taskType: "PROJECT_BRIEF",
        inputFingerprint: fp,
        status: "SUCCEEDED",
        reviewStatus: "PENDING_REVIEW",
      },
      orderBy: { createdAt: "desc" },
    });
    if (existing) return existing;
  } else {
    await db.studioAiExecution.updateMany({
      where: {
        leadId: lead.id,
        taskType: "PROJECT_BRIEF",
        reviewStatus: "PENDING_REVIEW",
      },
      data: { reviewStatus: "SUPERSEDED" },
    });
  }

  let priorAnalysis = null;
  if (input.analysisExecutionId) {
    const a = await db.studioAiExecution.findUnique({
      where: { id: input.analysisExecutionId },
    });
    if (a?.resultJson && a.status === "SUCCEEDED") {
      try {
        priorAnalysis = parseInquiryAnalysis(a.resultJson);
      } catch {
        priorAnalysis = null;
      }
    }
  } else {
    const latest = await db.studioAiExecution.findFirst({
      where: { leadId: lead.id, taskType: "INQUIRY_ANALYSIS", status: "SUCCEEDED" },
      orderBy: { createdAt: "desc" },
    });
    if (latest?.resultJson) {
      try {
        priorAnalysis = parseInquiryAnalysis(latest.resultJson);
      } catch {
        priorAnalysis = null;
      }
    }
  }

  await assertDailyBudget(db);

  const pending = await db.studioAiExecution.create({
    data: {
      leadId: lead.id,
      taskType: "PROJECT_BRIEF",
      provider: cfg.provider,
      model: cfg.provider === "mock" ? "mock-deterministic-v1" : cfg.model,
      promptId: prompt.id,
      promptVersion: prompt.version,
      schemaVersion: 1,
      inputFingerprint: fp,
      status: "PENDING",
      reviewStatus: "PENDING_REVIEW",
      actorId: actor.subjectId ?? actor.role,
      correlationId: input.correlationId ?? null,
    },
  });

  await db.studioAiExecution.update({
    where: { id: pending.id },
    data: { status: "RUNNING" },
  });

  const provider = resolveStudioAiProvider(cfg);
  try {
    const result = await provider.generateProjectBrief(ctx, priorAnalysis);
    parseProjectBrief(result.output);

    const saved = await db.studioAiExecution.update({
      where: { id: pending.id },
      data: {
        status: "SUCCEEDED",
        resultJson: result.output as unknown as Prisma.InputJsonValue,
        model: result.model,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        latencyMs: result.latencyMs,
        costEstimateUsd: estimateCost(result.promptTokens, result.completionTokens),
        completedAt: new Date(),
      },
    });

    await recordAiActivity(db, {
      leadId: lead.id,
      executionId: saved.id,
      eventType: "ai.project_brief_generated",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
      meta: { provider: cfg.provider, simulated: cfg.provider === "mock" },
    });

    return saved;
  } catch (err) {
    await db.studioAiExecution.update({
      where: { id: pending.id },
      data: {
        status: "FAILED",
        errorCategory: mapErrorCategory(err),
        completedAt: new Date(),
      },
    });
    throw err;
  }
}

export async function reviewExecution(
  db: StudioAiDb,
  actor: AuthzActor,
  input: {
    executionId: string;
    decision: "accept" | "edit" | "reject";
    editedResult?: unknown;
    acceptedFieldKeys?: string[];
    correlationId?: string;
  }
) {
  if (!canWriteResource(actor, { type: "lead" })) {
    throw authorizationError();
  }

  const row = await db.studioAiExecution.findUnique({ where: { id: input.executionId } });
  if (!row) throw notFoundError("AI execution not found");
  if (row.status !== "SUCCEEDED") {
    throw validationError("Only successful executions can be reviewed");
  }
  if (row.reviewStatus === "SUPERSEDED") {
    throw validationError("Recommendation is stale and was superseded");
  }

  if (input.decision === "reject") {
    const updated = await db.studioAiExecution.update({
      where: { id: row.id },
      data: {
        reviewStatus: "REJECTED",
        reviewedBy: actor.subjectId ?? actor.role,
        reviewedAt: new Date(),
      },
    });
    await recordAiActivity(db, {
      leadId: row.leadId,
      executionId: row.id,
      eventType: "ai.recommendation_rejected",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
    });
    return { execution: updated, leadPatch: null, convertPrefill: null };
  }

  let working = row.resultJson;
  let reviewStatus: "ACCEPTED" | "EDITED" = "ACCEPTED";
  if (input.decision === "edit") {
    if (row.taskType === "INQUIRY_ANALYSIS" || row.taskType === "QUALIFICATION_ASSIST") {
      working = parseInquiryAnalysis(input.editedResult ?? row.resultJson) as unknown as Prisma.JsonValue;
    } else {
      working = parseProjectBrief(input.editedResult ?? row.resultJson) as unknown as Prisma.JsonValue;
    }
    reviewStatus = "EDITED";
  }

  const keys = (input.acceptedFieldKeys ?? [...ACCEPTED_FIELD_ALLOWLIST]).filter((k) =>
    (ACCEPTED_FIELD_ALLOWLIST as readonly string[]).includes(k)
  );

  const applied = await applyAcceptedFields(db, {
    leadId: row.leadId,
    taskType: row.taskType as StudioAiTaskType,
    result: working,
    acceptedFieldKeys: keys,
  });

  const updated = await db.studioAiExecution.update({
    where: { id: row.id },
    data: {
      reviewStatus,
      editedJson:
        reviewStatus === "EDITED"
          ? (working as Prisma.InputJsonValue)
          : undefined,
      acceptedFields: keys as unknown as Prisma.InputJsonValue,
      reviewedBy: actor.subjectId ?? actor.role,
      reviewedAt: new Date(),
    },
  });

  await recordAiActivity(db, {
    leadId: row.leadId,
    executionId: row.id,
    eventType:
      reviewStatus === "EDITED"
        ? "ai.recommendation_edited"
        : "ai.recommendation_accepted",
    actor: actor.subjectId ?? actor.role,
    correlationId: input.correlationId,
    meta: { acceptedFields: keys },
  });

  return {
    execution: updated,
    leadPatch: applied.leadPatch,
    convertPrefill: applied.convertPrefill,
  };
}

export async function retryAIExecution(
  db: StudioAiDb,
  actor: AuthzActor,
  executionId: string,
  correlationId?: string
) {
  requireWrite(actor, { type: "lead" });
  const row = await db.studioAiExecution.findUnique({ where: { id: executionId } });
  if (!row) throw notFoundError("AI execution not found");
  if (row.status !== "FAILED") {
    throw validationError("Only failed executions can be retried");
  }
  if (row.errorCategory === "authorization" || row.errorCategory === "live_blocked") {
    throw validationError("Non-retryable failure");
  }
  if (row.taskType === "PROJECT_BRIEF") {
    return generateProjectBrief(db, actor, {
      leadId: row.leadId,
      forceRegenerate: true,
      correlationId,
    });
  }
  return analyzeLead(db, actor, {
    leadId: row.leadId,
    forceRegenerate: true,
    correlationId,
  });
}
