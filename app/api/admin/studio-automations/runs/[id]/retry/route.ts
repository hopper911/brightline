import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { retryAutomationRun } from "@/lib/modules/automation";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  process.env.STUDIO_OS_AUTOMATION_ENABLED =
    process.env.STUDIO_OS_AUTOMATION_ENABLED || "1";

  const { id } = await context.params;
  try {
    const run = await retryAutomationRun(prisma, id);
    return NextResponse.json({ ok: true, status: run.status, runId: run.id });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("automation retry failed", err);
    return NextResponse.json({ ok: false, error: "Failed to retry automation." }, { status: 500 });
  }
}
