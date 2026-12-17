import type { PrismaClient } from "@prisma/client";
import { isTestInvoice } from "./synthetic";

export type DataQualityFinding = {
  ruleId: string;
  description: string;
  severity: "info" | "warning" | "critical";
  entity: string;
  affectedCount: number;
  recommendation: string;
};

export async function runDataQualityChecks(
  db: PrismaClient
): Promise<{ asOf: string; findings: DataQualityFinding[] }> {
  const findings: DataQualityFinding[] = [];

  const [
    wonMissingLinks,
    readyMissingDeriv,
    staleLeases,
    deadWithoutError,
    pendingOld,
    orphanGalleries,
    invoices,
    successNullResult,
    reviewedMissingMeta,
  ] = await Promise.all([
    db.studioLead.count({
      where: {
        status: "WON",
        OR: [{ convertedClientId: null }, { convertedProjectId: null }],
      },
    }),
    db.studioMedia.count({
      where: {
        processingStatus: "READY",
        derivatives: { none: {} },
      },
    }),
    db.domainOutbox.count({
      where: {
        status: "PROCESSING",
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
      },
    }),
    db.studioAutomationRun.count({
      where: {
        status: { in: ["FAILED", "DEAD_LETTER"] },
        lastErrorCategory: null,
      },
    }),
    db.domainOutbox.count({
      where: {
        status: "PENDING",
        createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    }),
    db.$queryRaw<Array<{ c: bigint }>>`
      SELECT COUNT(*)::bigint AS c
      FROM "StudioGallery" g
      LEFT JOIN "StudioProject" p ON p.id = g."projectId"
      WHERE p.id IS NULL
    `.then((r) => Number(r[0]?.c ?? 0)),
    db.studioInvoice.findMany({
      select: { notes: true, paymentInstructions: true, total: true, amountPaid: true, balanceRemaining: true },
      take: 5000,
    }),
    db.$queryRaw<Array<{ c: bigint }>>`
      SELECT COUNT(*)::bigint AS c
      FROM "StudioAiExecution"
      WHERE status = 'SUCCEEDED' AND "resultJson" IS NULL
    `.then((r) => Number(r[0]?.c ?? 0)),
    db.studioAiExecution.count({
      where: {
        reviewStatus: { in: ["ACCEPTED", "EDITED", "REJECTED"] },
        OR: [{ reviewedAt: null }, { reviewedBy: null }],
      },
    }),
  ]);

  const testInvoiceCount = invoices.filter(isTestInvoice).length;
  let inconsistentBalances = 0;
  for (const inv of invoices) {
    const expected =
      Number(inv.total) - Number(inv.amountPaid) > 0
        ? Number(inv.total) - Number(inv.amountPaid)
        : 0;
    if (Math.abs(expected - Number(inv.balanceRemaining)) > 0.02) {
      inconsistentBalances += 1;
    }
  }

  findings.push(
    finding(
      "crm.won_missing_conversion_links",
      "WON leads missing convertedClientId or convertedProjectId",
      wonMissingLinks ? "critical" : "info",
      "StudioLead",
      wonMissingLinks,
      "Investigate conversion transaction integrity"
    ),
    finding(
      "assets.ready_missing_derivatives",
      "READY media without derivative rows",
      readyMissingDeriv ? "warning" : "info",
      "StudioMedia",
      readyMissingDeriv,
      "Re-run derivative processing or document intentional skips"
    ),
    finding(
      "collab.orphan_galleries",
      "Galleries referencing missing projects",
      orphanGalleries ? "critical" : "info",
      "StudioGallery",
      orphanGalleries,
      "Repair FK or remove orphan rows"
    ),
    finding(
      "finance.test_invoice_inventory",
      "Invoices classified as TEST demonstration records",
      "info",
      "StudioInvoice",
      testInvoiceCount,
      "Keep excluded from business revenue reporting"
    ),
    finding(
      "finance.inconsistent_balances",
      "Invoices where balanceRemaining ≠ max(total − amountPaid, 0)",
      inconsistentBalances ? "warning" : "info",
      "StudioInvoice",
      inconsistentBalances,
      "Recalculate invoice finance fields"
    ),
    finding(
      "automation.stale_processing_leases",
      "Outbox events stuck in PROCESSING with expired/null lease",
      staleLeases ? "warning" : "info",
      "DomainOutbox",
      staleLeases,
      "Run automation batch to reclaim leases"
    ),
    finding(
      "automation.failed_missing_error_category",
      "Failed/dead-letter runs without lastErrorCategory",
      deadWithoutError ? "warning" : "info",
      "StudioAutomationRun",
      deadWithoutError,
      "Inspect handler error mapping"
    ),
    finding(
      "automation.pending_older_than_24h",
      "Pending outbox events older than 24 hours",
      pendingOld ? "warning" : "info",
      "DomainOutbox",
      pendingOld,
      "Process batch or confirm automation intentionally paused"
    ),
    finding(
      "ai.succeeded_missing_result",
      "SUCCEEDED AI executions with null resultJson",
      successNullResult ? "warning" : "info",
      "StudioAiExecution",
      successNullResult,
      "Audit provider write path"
    ),
    finding(
      "ai.reviewed_missing_metadata",
      "Reviewed executions missing reviewedAt or reviewedBy",
      reviewedMissingMeta ? "warning" : "info",
      "StudioAiExecution",
      reviewedMissingMeta,
      "Enforce review metadata on accept/edit/reject"
    )
  );

  return { asOf: new Date().toISOString(), findings };
}

function finding(
  ruleId: string,
  description: string,
  severity: DataQualityFinding["severity"],
  entity: string,
  affectedCount: number,
  recommendation: string
): DataQualityFinding {
  return { ruleId, description, severity, entity, affectedCount, recommendation };
}
