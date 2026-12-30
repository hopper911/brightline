import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import {
  analyzeLead,
  generateProjectBrief,
  listLeadAIExecutions,
  reviewExecution,
  retryAIExecution,
  loadStudioAiConfig,
} from "@/lib/modules/studio-ai";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  const cfg = loadStudioAiConfig();
  try {
    const executions = await listLeadAIExecutions(prisma, adminCrmActor(), id);
    return NextResponse.json({
      ok: true,
      config: {
        enabled: cfg.enabled,
        provider: cfg.provider,
        simulated: cfg.provider === "mock",
        model: cfg.model,
      },
      executions,
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("list AI executions failed", err);
    return NextResponse.json({ ok: false, error: "Failed to list AI executions." }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  const { id } = await context.params;
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "analyze";
  const actor = adminCrmActor();
  const correlationId =
    typeof body.correlationId === "string" ? body.correlationId : undefined;

  try {
    if (action === "list") {
      const executions = await listLeadAIExecutions(prisma, actor, id);
      return NextResponse.json({ ok: true, executions });
    }

    if (action === "analyze") {
      const execution = await analyzeLead(prisma, actor, {
        leadId: id,
        forceRegenerate: body.forceRegenerate === true,
        correlationId,
      });
      const cfg = loadStudioAiConfig();
      return NextResponse.json({
        ok: true,
        execution,
        simulated: cfg.provider === "mock",
      });
    }

    if (action === "brief") {
      const execution = await generateProjectBrief(prisma, actor, {
        leadId: id,
        forceRegenerate: body.forceRegenerate === true,
        correlationId,
        analysisExecutionId:
          typeof body.analysisExecutionId === "string"
            ? body.analysisExecutionId
            : undefined,
      });
      const cfg = loadStudioAiConfig();
      return NextResponse.json({
        ok: true,
        execution,
        simulated: cfg.provider === "mock",
      });
    }

    if (action === "review") {
      const executionId = typeof body.executionId === "string" ? body.executionId : "";
      const decision = body.decision;
      if (!executionId || (decision !== "accept" && decision !== "edit" && decision !== "reject")) {
        return NextResponse.json({ ok: false, error: "Invalid review input." }, { status: 400 });
      }
      const result = await reviewExecution(prisma, actor, {
        executionId,
        decision,
        editedResult: body.editedResult,
        acceptedFieldKeys: Array.isArray(body.acceptedFieldKeys)
          ? body.acceptedFieldKeys.filter((k): k is string => typeof k === "string")
          : undefined,
        correlationId,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "retry") {
      const executionId = typeof body.executionId === "string" ? body.executionId : "";
      if (!executionId) {
        return NextResponse.json({ ok: false, error: "executionId required." }, { status: 400 });
      }
      const execution = await retryAIExecution(prisma, actor, executionId, correlationId);
      return NextResponse.json({ ok: true, execution });
    }

    return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("studio AI action failed", err);
    return NextResponse.json({ ok: false, error: "AI action failed." }, { status: 500 });
  }
}
