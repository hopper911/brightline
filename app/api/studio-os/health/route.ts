import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadAutomationConfig } from "@/lib/modules/automation/config";
import { loadStudioAiConfig } from "@/lib/modules/studio-ai/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public liveness/readiness for Studio OS (minimal — no secrets).
 * Optional integrations being disabled does not fail core readiness.
 */
export async function GET() {
  let database: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }

  const automation = loadAutomationConfig();
  const ai = loadStudioAiConfig();

  const ready = database === "ok";
  return NextResponse.json(
    {
      ok: ready,
      ts: new Date().toISOString(),
      checks: {
        app: "ok",
        database,
        automation: automation.enabled ? "enabled" : "disabled",
        ai: ai.enabled ? ai.provider : "disabled",
        storageMode: "local_default",
      },
    },
    { status: ready ? 200 : 503 }
  );
}
