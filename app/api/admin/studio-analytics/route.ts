import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import { getFullAnalyticsBundle } from "@/lib/modules/analytics";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const url = new URL(req.url);
  const filters = {
    preset: url.searchParams.get("preset") ?? "last_30_days",
    start: url.searchParams.get("start") ?? undefined,
    end: url.searchParams.get("end") ?? undefined,
    includeTestInvoices: url.searchParams.get("includeTestInvoices") === "1",
  };
  try {
    const report = await getFullAnalyticsBundle(prisma, adminCrmActor(), filters);
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("studio analytics failed", err);
    return NextResponse.json({ ok: false, error: "Failed to load analytics." }, { status: 500 });
  }
}
