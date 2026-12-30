import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import {
  getAiAnalyticsReport,
  getAssetAnalyticsReport,
  getAutomationAnalyticsReport,
  getCrmAnalyticsReport,
  getDataQualityReport,
  getDeliveryAnalyticsReport,
  getFinanceAnalyticsReport,
  getProjectAnalyticsReport,
} from "@/lib/modules/analytics";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DOMAINS = new Set([
  "crm",
  "projects",
  "assets",
  "finance",
  "ai",
  "automation",
  "data-quality",
  "delivery",
]);

export async function GET(
  req: Request,
  context: { params: Promise<{ domain: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { domain } = await context.params;
  if (!DOMAINS.has(domain)) {
    return NextResponse.json({ ok: false, error: "Unknown analytics domain." }, { status: 404 });
  }

  const url = new URL(req.url);
  const filters = {
    preset: url.searchParams.get("preset") ?? "last_30_days",
    start: url.searchParams.get("start") ?? undefined,
    end: url.searchParams.get("end") ?? undefined,
    includeTestInvoices: url.searchParams.get("includeTestInvoices") === "1",
  };
  const actor = adminCrmActor();

  try {
    let report;
    switch (domain) {
      case "crm":
        report = await getCrmAnalyticsReport(prisma, actor, filters);
        break;
      case "projects":
        report = await getProjectAnalyticsReport(prisma, actor, filters);
        break;
      case "assets":
        report = await getAssetAnalyticsReport(prisma, actor);
        break;
      case "delivery":
        report = await getDeliveryAnalyticsReport(prisma, actor, filters);
        break;
      case "finance":
        report = await getFinanceAnalyticsReport(prisma, actor, filters);
        break;
      case "ai":
        report = await getAiAnalyticsReport(prisma, actor, filters);
        break;
      case "automation":
        report = await getAutomationAnalyticsReport(prisma, actor);
        break;
      case "data-quality":
        report = await getDataQualityReport(prisma, actor);
        break;
      default:
        return NextResponse.json({ ok: false, error: "Unknown domain." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, domain, report });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("domain analytics failed", domain, err);
    return NextResponse.json({ ok: false, error: "Failed to load analytics domain." }, { status: 500 });
  }
}
