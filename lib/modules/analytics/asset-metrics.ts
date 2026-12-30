import type { PrismaClient } from "@prisma/client";
import { safePercent } from "./date-ranges";

export type AssetAnalytics = {
  total: number;
  ready: number;
  pending: number;
  processing: number;
  failed: number;
  readinessRate: number | null;
  failureRateAmongCompleted: number | null;
  sourceBytesSum: number | null;
  derivativeBytesSum: number | null;
  avgProcessingAttempts: number | null;
  note: string;
};

export async function computeAssetAnalytics(
  db: Pick<PrismaClient, "studioMedia" | "studioMediaDerivative">
): Promise<AssetAnalytics> {
  const [groups, sourceAgg, derivativeAgg, attemptsAgg] = await Promise.all([
    db.studioMedia.groupBy({
      by: ["processingStatus"],
      _count: { _all: true },
    }),
    db.studioMedia.aggregate({ _sum: { byteSize: true } }),
    db.studioMediaDerivative.aggregate({ _sum: { bytes: true } }),
    db.studioMedia.aggregate({ _avg: { processingAttempts: true } }),
  ]);

  const counts: Record<string, number> = {};
  let total = 0;
  for (const g of groups) {
    counts[g.processingStatus] = g._count._all;
    total += g._count._all;
  }
  const ready = counts.READY ?? 0;
  const pending = counts.PENDING ?? 0;
  const processing = (counts.PROCESSING ?? 0) + (counts.UPLOADING ?? 0);
  const failed = counts.FAILED ?? 0;
  const completed = ready + failed;

  return {
    total,
    ready,
    pending,
    processing,
    failed,
    readinessRate: safePercent(ready, total),
    failureRateAmongCompleted: safePercent(failed, completed),
    sourceBytesSum: sourceAgg._sum.byteSize ?? null,
    derivativeBytesSum: derivativeAgg._sum.bytes ?? null,
    avgProcessingAttempts: attemptsAgg._avg.processingAttempts ?? null,
    note:
      "Synthetic three-image Day 6 benchmarks are documentation evidence, not live commercial KPIs",
  };
}
