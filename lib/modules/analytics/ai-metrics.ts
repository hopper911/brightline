import type { PrismaClient } from "@prisma/client";
import type { DateRangeResolved } from "./contracts";
import { safePercent } from "./date-ranges";

export type AiAnalytics = {
  requested: number;
  succeeded: number;
  failed: number;
  awaitingReview: number;
  accepted: number;
  edited: number;
  rejected: number;
  acceptanceRate: number | null;
  avgLatencyMsMock: number | null;
  avgLatencyMsLive: number | null;
  mockCount: number;
  liveCount: number;
  promptTokensSum: number | null;
  completionTokensSum: number | null;
  estimatedCostUsdSum: string | null;
  byProvider: Array<{ provider: string; count: number }>;
  notes: string[];
};

export async function computeAiAnalytics(
  db: Pick<PrismaClient, "studioAiExecution">,
  range: DateRangeResolved
): Promise<AiAnalytics> {
  const inRange = {
    createdAt: { gte: range.startInclusive, lt: range.endExclusive },
  };

  const rows = await db.studioAiExecution.findMany({
    where: inRange,
    select: {
      status: true,
      reviewStatus: true,
      provider: true,
      latencyMs: true,
      promptTokens: true,
      completionTokens: true,
      costEstimateUsd: true,
    },
  });

  let succeeded = 0;
  let failed = 0;
  let awaitingReview = 0;
  let accepted = 0;
  let edited = 0;
  let rejected = 0;
  let mockCount = 0;
  let liveCount = 0;
  let mockLatency = 0;
  let mockLatencyN = 0;
  let liveLatency = 0;
  let liveLatencyN = 0;
  let promptTokensSum = 0;
  let completionTokensSum = 0;
  let hasAnyCost = false;
  let costSum = 0;
  const byProviderMap = new Map<string, number>();

  for (const r of rows) {
    byProviderMap.set(r.provider, (byProviderMap.get(r.provider) ?? 0) + 1);
    if (r.status === "SUCCEEDED") succeeded += 1;
    if (r.status === "FAILED") failed += 1;
    if (r.reviewStatus === "PENDING_REVIEW") awaitingReview += 1;
    if (r.reviewStatus === "ACCEPTED") accepted += 1;
    if (r.reviewStatus === "EDITED") edited += 1;
    if (r.reviewStatus === "REJECTED") rejected += 1;

    const isMock = r.provider === "mock";
    if (isMock) mockCount += 1;
    else if (r.provider === "openai") liveCount += 1;

    if (r.latencyMs != null) {
      if (isMock) {
        mockLatency += r.latencyMs;
        mockLatencyN += 1;
      } else if (r.provider === "openai") {
        liveLatency += r.latencyMs;
        liveLatencyN += 1;
      }
    }
    if (r.promptTokens != null) promptTokensSum += r.promptTokens;
    if (r.completionTokens != null) completionTokensSum += r.completionTokens;
    if (r.costEstimateUsd != null) {
      hasAnyCost = true;
      costSum += Number(r.costEstimateUsd);
    }
  }

  const reviewed = accepted + edited + rejected;

  return {
    requested: rows.length,
    succeeded,
    failed,
    awaitingReview,
    accepted,
    edited,
    rejected,
    acceptanceRate: safePercent(accepted + edited, reviewed),
    avgLatencyMsMock: mockLatencyN ? Math.round(mockLatency / mockLatencyN) : null,
    avgLatencyMsLive: liveLatencyN ? Math.round(liveLatency / liveLatencyN) : null,
    mockCount,
    liveCount,
    promptTokensSum: promptTokensSum || null,
    completionTokensSum: completionTokensSum || null,
    estimatedCostUsdSum: hasAnyCost ? costSum.toFixed(6) : null,
    byProvider: [...byProviderMap.entries()].map(([provider, count]) => ({
      provider,
      count,
    })),
    notes: [
      "Mock and live latency are never blended into one model KPI",
      "Missing costEstimateUsd is N/A, not $0",
      "Acceptance rate denominator = reviewed executions only",
    ],
  };
}
