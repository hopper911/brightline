import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { loadAutomationConfig } from "@/lib/modules/automation/config";
import { loadStudioAiConfig } from "@/lib/modules/studio-ai/config";
import { collectAutomationMetrics } from "@/lib/modules/automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin diagnostics — no DSNs, secrets, or connection strings. */
export async function GET(req: Request) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  let database: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }

  const automation = loadAutomationConfig();
  const ai = loadStudioAiConfig();
  const metrics =
    database === "ok"
      ? await collectAutomationMetrics(prisma).catch(() => null)
      : null;

  const pendingOld =
    database === "ok"
      ? await prisma.domainOutbox.count({
          where: {
            status: "PENDING",
            createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
        })
      : null;

  return NextResponse.json({
    ok: database === "ok",
    ts: new Date().toISOString(),
    checks: {
      database,
      automationEnabled: automation.enabled,
      automationEmailMode: automation.emailMode,
      automationWebhookMode: automation.webhookMode,
      aiEnabled: ai.enabled,
      aiProvider: ai.provider,
      cloudStorageConfigured: Boolean(
        process.env.R2_BUCKET?.trim() || process.env.S3_BUCKET?.trim()
      ),
      localStoragePreferred: true,
    },
    queue: metrics
      ? {
          pendingEvents: metrics.events.pending,
          processingEvents: metrics.events.processing,
          deadLetterRuns: metrics.runs.deadLetter,
          pendingOlderThan24h: pendingOld,
        }
      : null,
  });
}
