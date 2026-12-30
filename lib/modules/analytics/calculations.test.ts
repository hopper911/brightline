import { describe, expect, it } from "vitest";
import {
  cohortConversionRate,
  resolveDateRange,
  safePercent,
} from "./date-ranges";
import { escapeCsvCell, toCsv, buildExportDocument } from "./csv";
import { isTestInvoice, isSyntheticLeadEmail, isSyntheticIdempotencyKey } from "./synthetic";
import { invoiceBalanceMath } from "@/lib/modules/finance/math";
import { Prisma } from "@prisma/client";
import { METRIC_REGISTRY } from "./metric-registry";

describe("Day 10 date ranges", () => {
  it("resolves last_30_days with previous period of equal length", () => {
    const now = new Date("2026-12-16T15:00:00.000Z");
    const r = resolveDateRange({ preset: "last_30_days" }, now);
    expect(r.endExclusive.getTime() - r.startInclusive.getTime()).toBe(30 * 86_400_000);
    expect(r.previousEndExclusive.getTime()).toBe(r.startInclusive.getTime());
    expect(r.previousEndExclusive.getTime() - r.previousStartInclusive.getTime()).toBe(
      30 * 86_400_000
    );
  });

  it("rejects invalid custom ranges", () => {
    expect(() =>
      resolveDateRange({
        preset: "custom",
        start: "2026-12-10T00:00:00.000Z",
        end: "2026-12-01T00:00:00.000Z",
      })
    ).toThrow();
  });
});

describe("Day 10 metric math", () => {
  it("computes 25% cohort conversion for 2/8", () => {
    expect(cohortConversionRate(2, 8)).toBe(0.25);
  });

  it("returns null for empty denominator (N/A)", () => {
    expect(cohortConversionRate(0, 0)).toBeNull();
    expect(safePercent(1, 0)).toBeNull();
  });

  it("computes 70% task completion for 7/10", () => {
    expect(safePercent(7, 10)).toBe(0.7);
  });
});

describe("Day 10 finance classification", () => {
  it("detects TEST invoices and excludes from business labeling helpers", () => {
    expect(
      isTestInvoice({
        notes: "Issued as TEST — NOT PAYABLE",
        paymentInstructions: "TEST — NOT PAYABLE",
      })
    ).toBe(true);
    expect(isTestInvoice({ notes: "Normal invoice", paymentInstructions: null })).toBe(false);
  });

  it("uses Decimal balance math", () => {
    const bal = invoiceBalanceMath({
      total: new Prisma.Decimal("2500.00"),
      amountPaid: new Prisma.Decimal("0"),
    });
    expect(bal.balanceRemaining).toBe("2500.00");
  });
});

describe("Day 10 synthetic markers", () => {
  it("classifies fixture emails and idempotency keys", () => {
    expect(isSyntheticLeadEmail("alex+d10-1@example-architecture.test")).toBe(true);
    expect(isSyntheticIdempotencyKey("so-001-day10-crm")).toBe(true);
  });
});

describe("Day 10 CSV safety", () => {
  it("escapes formula injection and quotes", () => {
    expect(escapeCsvCell("=cmd")).toBe("'=cmd");
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    const csv = toCsv([{ a: "=1+1", b: "ok" }], ["a", "b"]);
    expect(csv).toContain("'=1+1");
  });

  it("builds export with metadata", () => {
    const doc = buildExportDocument({
      title: "CRM",
      periodLabel: "last_30_days",
      generatedAt: "2026-12-16T00:00:00.000Z",
      environment: "studio-os-dev",
      filters: { preset: "last_30_days" },
      columns: ["metric", "value"],
      rows: [{ metric: "x", value: 1 }],
    });
    expect(doc).toContain("report_title");
    expect(doc).toContain("studio-os-dev");
  });
});

describe("Day 10 metric registry", () => {
  it("includes governed CRM and finance metrics", () => {
    const ids = METRIC_REGISTRY.map((m) => m.id);
    expect(ids).toContain("crm.cohort_conversion_rate");
    expect(ids).toContain("finance.business_revenue");
    expect(ids).toContain("automation.success_rate");
  });
});
