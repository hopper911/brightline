import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { processAutomationBatch } from "@/lib/modules/automation";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  let body: { limit?: number } = {};
  try {
    body = (await req.json()) as { limit?: number };
  } catch {
    body = {};
  }

  process.env.STUDIO_OS_AUTOMATION_ENABLED =
    process.env.STUDIO_OS_AUTOMATION_ENABLED || "1";
  if (!process.env.STUDIO_OS_AUTOMATION_EMAIL_MODE) {
    process.env.STUDIO_OS_AUTOMATION_EMAIL_MODE = "mock";
  }
  if (!process.env.STUDIO_OS_AUTOMATION_WEBHOOK_MODE) {
    process.env.STUDIO_OS_AUTOMATION_WEBHOOK_MODE = "mock";
  }
  if (!process.env.STUDIO_OS_AUTOMATION_N8N_MODE) {
    process.env.STUDIO_OS_AUTOMATION_N8N_MODE = "mock";
  }

  try {
    const limit =
      typeof body.limit === "number" ? Math.min(50, Math.max(1, body.limit)) : 20;
    const result = await processAutomationBatch(prisma, limit);
    return NextResponse.json({
      ok: true,
      claimed: result.claimed,
      enabled: result.enabled,
      results: result.results,
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("automation process failed", err);
    return NextResponse.json({ ok: false, error: "Failed to process automations." }, { status: 500 });
  }
}
