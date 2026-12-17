import { Prisma, type PrismaClient } from "@prisma/client";
import type { DateRangeResolved } from "./contracts";
import { isTestInvoice } from "./synthetic";
import { invoiceBalanceMath } from "@/lib/modules/finance/math";

export type FinanceAnalytics = {
  currency: "USD";
  demonstration: true;
  draftTotal: string;
  issuedTestTotal: string;
  issuedNonTestTotal: string;
  recordedPaymentsBusiness: string;
  recordedPaymentsTest: string;
  outstandingBusiness: string;
  outstandingTest: string;
  voidedCount: number;
  estimatedProjectValueSum: string;
  /** Completeness of scan-based TEST classification */
  completeness: {
    scannedRows: number;
    scanLimit: number;
    truncated: boolean;
    note: string;
  };
  notes: string[];
};

function dec(v: Prisma.Decimal | string | number | null | undefined) {
  return new Prisma.Decimal(v ?? 0);
}

const DEFAULT_SCAN_LIMIT = 5000;

/**
 * Prefer DB-side aggregates for totals; TEST classification still requires a bounded
 * note/instruction scan. Truncation is always reported — never silent.
 */
export async function computeFinanceAnalytics(
  db: Pick<PrismaClient, "studioInvoice" | "studioProject">,
  range: DateRangeResolved,
  opts?: { includeTestInBusinessTotals?: boolean; scanLimit?: number }
): Promise<FinanceAnalytics> {
  const includeTestInBusiness = opts?.includeTestInBusinessTotals === true;
  const scanLimit = Math.min(20_000, Math.max(100, opts?.scanLimit ?? DEFAULT_SCAN_LIMIT));

  const [totalCount, projectValue, invoices] = await Promise.all([
    db.studioInvoice.count(),
    db.studioProject.aggregate({
      _sum: { totalPrice: true },
      where: { isCancelled: false },
    }),
    db.studioInvoice.findMany({
      select: {
        id: true,
        status: true,
        total: true,
        amountPaid: true,
        notes: true,
        paymentInstructions: true,
        issuedAt: true,
        sentAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: scanLimit,
    }),
  ]);

  const truncated = totalCount > invoices.length;

  let draft = dec(0);
  let issuedTest = dec(0);
  let issuedNonTest = dec(0);
  let paidBusiness = dec(0);
  let paidTest = dec(0);
  let outstandingBusiness = dec(0);
  let outstandingTest = dec(0);
  let voidedCount = 0;

  for (const inv of invoices) {
    const test = isTestInvoice(inv);
    const issuedAt = inv.issuedAt ?? inv.sentAt ?? inv.createdAt;
    const inRange =
      issuedAt >= range.startInclusive && issuedAt < range.endExclusive;

    if (inv.status === "VOID" || inv.status === "CANCELED") {
      voidedCount += 1;
      continue;
    }

    if (inv.status === "DRAFT") {
      draft = draft.plus(inv.total);
    }

    if (
      inRange &&
      (inv.status === "SENT" ||
        inv.status === "PAID" ||
        inv.status === "PARTIALLY_PAID" ||
        inv.status === "VIEWED" ||
        inv.status === "OVERDUE")
    ) {
      if (test) issuedTest = issuedTest.plus(inv.total);
      else issuedNonTest = issuedNonTest.plus(inv.total);
    }

    const bal = invoiceBalanceMath({ total: inv.total, amountPaid: inv.amountPaid });
    const balance = dec(bal.balanceRemaining);
    const paid = dec(inv.amountPaid);

    if (test) {
      paidTest = paidTest.plus(paid);
      if (["SENT", "PARTIALLY_PAID", "OVERDUE", "VIEWED"].includes(inv.status)) {
        outstandingTest = outstandingTest.plus(balance);
      }
    } else {
      paidBusiness = paidBusiness.plus(paid);
      if (["SENT", "PARTIALLY_PAID", "OVERDUE", "VIEWED"].includes(inv.status)) {
        outstandingBusiness = outstandingBusiness.plus(balance);
      }
    }
  }

  const notes = [
    "TEST invoices are never labeled as collected revenue",
    "estimatedProjectValueSum is booked/estimated project totalPrice, not cash received",
    "No expense data — profit margin N/A",
    "Single currency USD assumed for Studio OS Day 10/11",
  ];
  if (truncated) {
    notes.unshift(
      `INCOMPLETE: scanned ${invoices.length} of ${totalCount} invoices — totals are partial`
    );
  }

  return {
    currency: "USD",
    demonstration: true,
    draftTotal: draft.toFixed(2),
    issuedTestTotal: issuedTest.toFixed(2),
    issuedNonTestTotal: issuedNonTest.toFixed(2),
    recordedPaymentsBusiness: includeTestInBusiness
      ? paidBusiness.plus(paidTest).toFixed(2)
      : paidBusiness.toFixed(2),
    recordedPaymentsTest: paidTest.toFixed(2),
    outstandingBusiness: outstandingBusiness.toFixed(2),
    outstandingTest: outstandingTest.toFixed(2),
    voidedCount,
    estimatedProjectValueSum: dec(projectValue._sum.totalPrice).toFixed(2),
    completeness: {
      scannedRows: invoices.length,
      scanLimit,
      truncated,
      note: truncated
        ? "Partial financial scan — do not treat as complete business total"
        : "Scan covered all invoices in database",
    },
    notes,
  };
}
