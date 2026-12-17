import type { PrismaClient } from "@prisma/client";
import type { DateRangeResolved } from "./contracts";
import { safePercent } from "./date-ranges";

export type CrmAnalytics = {
  leadsCreatedInRange: number;
  leadsByStatus: Record<string, number>;
  leadsByServiceType: Array<{ serviceType: string; count: number }>;
  leadsByInquirySource: Array<{ source: string; count: number }>;
  qualifiedOpen: number;
  convertedWon: number;
  lost: number;
  overdueFollowUps: number;
  followUpsDue: number;
  /** Cohort: created in range, status WON at query time */
  cohortEligible: number;
  cohortConverted: number;
  cohortConversionRate: number | null;
  /** Conversions occurring during range (status became WON via updatedAt heuristic — labeled limited) */
  conversionsInPeriodLimited: number | null;
  conversionsInPeriodNote: string;
  responseTimeMs: null;
  responseTimeNote: string;
  estimatedPipelineValue: null;
  pipelineValueNote: string;
};

export async function computeCrmAnalytics(
  db: Pick<PrismaClient, "studioLead">,
  range: DateRangeResolved,
  now = new Date()
): Promise<CrmAnalytics> {
  const inRange = {
    createdAt: { gte: range.startInclusive, lt: range.endExclusive },
  };

  const [
    leadsCreatedInRange,
    statusGroups,
    serviceGroups,
    sourceGroups,
    qualifiedOpen,
    convertedWon,
    lost,
    overdueFollowUps,
    followUpsDue,
    cohortEligible,
    cohortConverted,
  ] = await Promise.all([
    db.studioLead.count({ where: inRange }),
    db.studioLead.groupBy({ by: ["status"], _count: { _all: true } }),
    db.studioLead.groupBy({
      by: ["serviceType"],
      where: inRange,
      _count: { _all: true },
    }),
    db.studioLead.groupBy({
      by: ["inquirySource"],
      where: inRange,
      _count: { _all: true },
    }),
    db.studioLead.count({ where: { status: "QUALIFIED" } }),
    db.studioLead.count({ where: { status: "WON" } }),
    db.studioLead.count({ where: { status: "LOST" } }),
    db.studioLead.count({
      where: {
        followUpDate: { lt: now },
        status: { notIn: ["WON", "LOST", "ARCHIVED"] },
      },
    }),
    db.studioLead.count({
      where: {
        followUpDate: { gte: now, lt: range.endExclusive },
        status: { notIn: ["WON", "LOST", "ARCHIVED"] },
      },
    }),
    db.studioLead.count({ where: inRange }),
    db.studioLead.count({
      where: { ...inRange, status: "WON" },
    }),
  ]);

  const leadsByStatus = Object.fromEntries(
    statusGroups.map((g) => [g.status, g._count._all])
  );

  return {
    leadsCreatedInRange,
    leadsByStatus,
    leadsByServiceType: serviceGroups.map((g) => ({
      serviceType: g.serviceType ?? "(unset)",
      count: g._count._all,
    })),
    leadsByInquirySource: sourceGroups.map((g) => ({
      source: g.inquirySource ?? "(unset)",
      count: g._count._all,
    })),
    qualifiedOpen,
    convertedWon,
    lost,
    overdueFollowUps,
    followUpsDue,
    cohortEligible,
    cohortConverted,
    cohortConversionRate: safePercent(cohortConverted, cohortEligible),
    conversionsInPeriodLimited: null,
    conversionsInPeriodNote:
      "No authoritative first-conversion timestamp; period conversion count withheld (N/A)",
    responseTimeMs: null,
    responseTimeNote:
      "No verified first-response timestamp; updatedAt is not used as a substitute",
    estimatedPipelineValue: null,
    pipelineValueNote:
      "No authoritative commercial value field on StudioLead; pipeline value N/A",
  };
}
