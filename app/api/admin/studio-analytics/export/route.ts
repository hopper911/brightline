import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import {
  buildExportDocument,
  getCrmAnalyticsReport,
  getFinanceAnalyticsReport,
  getProjectAnalyticsReport,
  getAutomationAnalyticsReport,
} from "@/lib/modules/analytics";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  let body: { domain?: string; preset?: string } = {};
  try {
    body = (await req.json()) as { domain?: string; preset?: string };
  } catch {
    body = {};
  }

  const domain = body.domain ?? "crm";
  const filters = { preset: body.preset ?? "last_30_days" };
  const actor = adminCrmActor();

  try {
    let title = "Studio OS analytics";
    let rows: Array<Record<string, unknown>> = [];
    let columns: string[] = [];

    if (domain === "crm") {
      const report = await getCrmAnalyticsReport(prisma, actor, filters);
      title = "CRM performance";
      columns = ["metric", "value"];
      rows = [
        { metric: "leads_created", value: report.crm.leadsCreatedInRange },
        { metric: "cohort_eligible", value: report.crm.cohortEligible },
        { metric: "cohort_converted", value: report.crm.cohortConverted },
        {
          metric: "cohort_conversion_rate",
          value:
            report.crm.cohortConversionRate == null
              ? "N/A"
              : (report.crm.cohortConversionRate * 100).toFixed(2) + "%",
        },
        { metric: "overdue_follow_ups", value: report.crm.overdueFollowUps },
      ];
    } else if (domain === "projects") {
      const report = await getProjectAnalyticsReport(prisma, actor, filters);
      title = "Project operations";
      columns = ["metric", "value"];
      rows = [
        { metric: "active_projects", value: report.projects.activeProjects },
        { metric: "tasks_done", value: report.projects.tasksDone },
        { metric: "tasks_eligible", value: report.projects.tasksEligible },
        {
          metric: "task_completion_rate",
          value:
            report.projects.taskCompletionRate == null
              ? "N/A"
              : (report.projects.taskCompletionRate * 100).toFixed(2) + "%",
        },
      ];
    } else if (domain === "finance") {
      const report = await getFinanceAnalyticsReport(prisma, actor, filters);
      title = "Financial summary (demonstration)";
      columns = ["metric", "value", "note"];
      rows = [
        {
          metric: "issued_test_total",
          value: report.finance.issuedTestTotal,
          note: "TEST — not revenue",
        },
        {
          metric: "recorded_payments_business",
          value: report.finance.recordedPaymentsBusiness,
          note: "excludes TEST",
        },
        {
          metric: "outstanding_business",
          value: report.finance.outstandingBusiness,
          note: "excludes TEST",
        },
      ];
    } else if (domain === "automation") {
      const report = await getAutomationAnalyticsReport(prisma, actor);
      title = "Automation reliability";
      columns = ["metric", "value"];
      rows = [
        { metric: "events_total", value: report.automation.events.total },
        { metric: "runs_succeeded", value: report.automation.runs.succeeded },
        {
          metric: "success_rate",
          value:
            report.automation.successRate == null
              ? "N/A"
              : (report.automation.successRate * 100).toFixed(2) + "%",
        },
        {
          metric: "dead_letter",
          value: report.automation.deadLetterNeedingAttention,
        },
      ];
    } else {
      return NextResponse.json({ ok: false, error: "Unsupported export domain." }, { status: 400 });
    }

    const csv = buildExportDocument({
      title,
      periodLabel: String(filters.preset),
      generatedAt: new Date().toISOString(),
      environment: "studio-os-dev",
      filters,
      columns,
      rows,
      maxRows: 5000,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="studio-os-${domain}-analytics.csv"`,
      },
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("analytics export failed", err);
    return NextResponse.json({ ok: false, error: "Export failed." }, { status: 500 });
  }
}
