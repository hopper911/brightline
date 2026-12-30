import type { PrismaClient } from "@prisma/client";
import { AnalyticsFilterSchema, type AnalyticsFilters } from "./contracts";
import { resolveDateRange } from "./date-ranges";
import { computeCrmAnalytics } from "./crm-metrics";
import { computeProjectAnalytics } from "./project-metrics";
import { computeAssetAnalytics } from "./asset-metrics";
import { computeDeliveryAnalytics } from "./delivery-metrics";
import { computeFinanceAnalytics } from "./finance-metrics";
import { computeAiAnalytics } from "./ai-metrics";
import { computeAutomationAnalytics } from "./automation-metrics";
import { runDataQualityChecks } from "./data-quality";
import { DEV_BANNER } from "./synthetic";
import { METRIC_REGISTRY } from "./metric-registry";
import { validationError } from "@/lib/shared/errors/app-error";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireRead } from "@/lib/shared/authz/roles";

export type AnalyticsDb = PrismaClient;

function parseFilters(raw: unknown): AnalyticsFilters {
  const parsed = AnalyticsFilterSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    throw validationError(parsed.error.issues[0]?.message ?? "Invalid analytics filters");
  }
  return parsed.data;
}

export async function getExecutiveOverview(db: AnalyticsDb, actor: AuthzActor, rawFilters?: unknown) {
  requireRead(actor, { type: "lead" });
  const filters = parseFilters(rawFilters);
  const range = resolveDateRange(filters);
  const [crm, projects, assets, finance, ai, automation] = await Promise.all([
    computeCrmAnalytics(db, range),
    computeProjectAnalytics(db, range),
    computeAssetAnalytics(db),
    computeFinanceAnalytics(db, range, {
      includeTestInBusinessTotals: filters.includeTestInvoices,
    }),
    computeAiAnalytics(db, range),
    computeAutomationAnalytics(db),
  ]);

  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    range,
    filters,
    overview: {
      newInquiries: crm.leadsCreatedInRange,
      qualifiedOpen: crm.qualifiedOpen,
      convertedWon: crm.convertedWon,
      cohortConversionRate: crm.cohortConversionRate,
      activeProjects: projects.activeProjects,
      upcomingShoots: projects.upcomingShoots,
      overdueTasks: projects.outstandingTasks,
      awaitingClientApproval: projects.inReview,
      estimatedProjectValue: finance.estimatedProjectValueSum,
      issuedTestInvoices: finance.issuedTestTotal,
      outstandingBusiness: finance.outstandingBusiness,
      recordedPaymentsBusiness: finance.recordedPaymentsBusiness,
      assetsTotal: assets.total,
      assetsReady: assets.ready,
      assetsFailed: assets.failed,
      aiRequested: ai.requested,
      aiAwaitingReview: ai.awaitingReview,
      automationSuccessRate: automation.successRate,
      automationDeadLetter: automation.deadLetterNeedingAttention,
    },
    definitions: METRIC_REGISTRY.filter((m) =>
      [
        "crm.leads_created",
        "crm.cohort_conversion_rate",
        "ops.active_projects",
        "finance.business_revenue",
        "automation.success_rate",
      ].includes(m.id)
    ),
  };
}

export async function getCrmAnalyticsReport(db: AnalyticsDb, actor: AuthzActor, rawFilters?: unknown) {
  requireRead(actor, { type: "lead" });
  const filters = parseFilters(rawFilters);
  const range = resolveDateRange(filters);
  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    range,
    crm: await computeCrmAnalytics(db, range),
  };
}

export async function getProjectAnalyticsReport(
  db: AnalyticsDb,
  actor: AuthzActor,
  rawFilters?: unknown
) {
  requireRead(actor, { type: "project" });
  const filters = parseFilters(rawFilters);
  const range = resolveDateRange(filters);
  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    range,
    projects: await computeProjectAnalytics(db, range),
  };
}

export async function getAssetAnalyticsReport(db: AnalyticsDb, actor: AuthzActor) {
  requireRead(actor, { type: "project" });
  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    assets: await computeAssetAnalytics(db),
  };
}

export async function getDeliveryAnalyticsReport(
  db: AnalyticsDb,
  actor: AuthzActor,
  rawFilters?: unknown
) {
  requireRead(actor, { type: "gallery" });
  const filters = parseFilters(rawFilters);
  const range = resolveDateRange(filters);
  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    range,
    delivery: await computeDeliveryAnalytics(db, range),
  };
}

export async function getFinanceAnalyticsReport(
  db: AnalyticsDb,
  actor: AuthzActor,
  rawFilters?: unknown
) {
  requireRead(actor, { type: "invoice" });
  const filters = parseFilters(rawFilters);
  const range = resolveDateRange(filters);
  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    range,
    finance: await computeFinanceAnalytics(db, range, {
      includeTestInBusinessTotals: filters.includeTestInvoices,
    }),
  };
}

export async function getAiAnalyticsReport(db: AnalyticsDb, actor: AuthzActor, rawFilters?: unknown) {
  requireRead(actor, { type: "lead" });
  const filters = parseFilters(rawFilters);
  const range = resolveDateRange(filters);
  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    range,
    ai: await computeAiAnalytics(db, range),
  };
}

export async function getAutomationAnalyticsReport(db: AnalyticsDb, actor: AuthzActor) {
  requireRead(actor, { type: "lead" });
  return {
    banner: DEV_BANNER,
    calculatedAt: new Date().toISOString(),
    automation: await computeAutomationAnalytics(db),
  };
}

export async function getDataQualityReport(db: AnalyticsDb, actor: AuthzActor) {
  requireRead(actor, { type: "lead" });
  const report = await runDataQualityChecks(db);
  return { banner: DEV_BANNER, ...report };
}

export async function getFullAnalyticsBundle(db: AnalyticsDb, actor: AuthzActor, rawFilters?: unknown) {
  requireRead(actor, { type: "lead" });
  const filters = parseFilters(rawFilters);
  const range = resolveDateRange(filters);
  const [executive, delivery, quality] = await Promise.all([
    getExecutiveOverview(db, actor, filters),
    computeDeliveryAnalytics(db, range),
    runDataQualityChecks(db),
  ]);
  return { ...executive, delivery, dataQuality: quality };
}
