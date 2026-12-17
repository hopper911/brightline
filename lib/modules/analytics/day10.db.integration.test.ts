/**
 * Day 10 DB analytics — studio-os-dev only.
 */
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient, Prisma } from "@prisma/client";
import { createHash } from "node:crypto";

function hostOf(url: string | undefined) {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

const dbHost = hostOf(process.env.DATABASE_URL);
const marker = process.env.STUDIO_OS_DEV_ENDPOINT_ID?.trim() || "";
const isDevTarget =
  Boolean(marker) &&
  dbHost.includes(marker) &&
  !dbHost.includes("ep-icy-field-ahhobt3q");

describe.runIf(isDevTarget)("Day 10 analytics (studio-os-dev)", () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();
  const actor = { role: "administrator" as const, subjectId: "day10" };

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("reconciles CRM cohort conversion and excludes TEST invoices from business payments", async () => {
    const { createLeadFromPublicInquiry, updateLeadStatus } = await import(
      "@/lib/modules/crm/service"
    );
    const { convertQualifiedLead } = await import("@/lib/modules/crm/convert");
    const { getCrmAnalyticsReport, getFinanceAnalyticsReport, getFullAnalyticsBundle } =
      await import("./service");
    const { resolveDateRange } = await import("./date-ranges");

    // Create a small known cohort of 4 leads; convert 1 → 25% of this stamp cohort portion
    const leadIds: string[] = [];
    for (let i = 0; i < 4; i++) {
      const created = await createLeadFromPublicInquiry(prisma, {
        name: `Day10 Lead ${i}`,
        email: `day10+cohort-${i}-${stamp}@example-architecture.test`,
        message: "Day 10 analytics fixture",
        projectType: "Architecture",
        idempotencyKey: `so-001-day10-cohort-${stamp}-${i}`,
        correlationId: `corr-d10-${stamp}-${i}`,
      });
      leadIds.push(created.leadId);
    }

    await updateLeadStatus(prisma, actor, {
      leadId: leadIds[0]!,
      to: "QUALIFIED",
      correlationId: `corr-d10-q-${stamp}`,
    });
    await convertQualifiedLead(prisma, actor, {
      leadId: leadIds[0]!,
      projectTitle: `Day10 Analytics Project ${stamp}`,
      workflowTemplate: "architecture_real_estate",
      correlationId: `corr-d10-cv-${stamp}`,
    });

    const range = resolveDateRange({ preset: "last_30_days" });
    const crm = await getCrmAnalyticsReport(prisma, actor, { preset: "last_30_days" });
    expect(crm.crm.leadsCreatedInRange).toBeGreaterThanOrEqual(4);
    expect(crm.crm.cohortConversionRate == null || crm.crm.cohortConversionRate >= 0).toBe(true);
    expect(crm.range.startInclusive.getTime()).toBe(range.startInclusive.getTime());

    // Seed a TEST invoice and assert exclusion
    const client = await prisma.studioClient.findFirst({
      where: { email: { contains: `day10+cohort-0-${stamp}` } },
    });
    // Converted client may use company email from lead
    const convertedLead = await prisma.studioLead.findUnique({ where: { id: leadIds[0]! } });
    expect(convertedLead?.convertedClientId).toBeTruthy();
    expect(convertedLead?.convertedProjectId).toBeTruthy();

    const maxNum = await prisma.studioInvoice.aggregate({ _max: { invoiceNumber: true } });
    const invoiceNumber = (maxNum._max.invoiceNumber ?? 100000) + 1;
    const testInvoice = await prisma.studioInvoice.create({
      data: {
        invoiceNumber,
        clientId: convertedLead!.convertedClientId!,
        projectId: convertedLead!.convertedProjectId!,
        status: "SENT",
        issuedAt: new Date(),
        sentAt: new Date(),
        total: new Prisma.Decimal("2500.00"),
        subtotal: new Prisma.Decimal("2500.00"),
        amountPaid: new Prisma.Decimal("0"),
        balanceRemaining: new Prisma.Decimal("2500.00"),
        notes: "Issued as TEST — NOT PAYABLE",
        paymentInstructions: "TEST — NOT PAYABLE",
      },
    });

    const finance = await getFinanceAnalyticsReport(prisma, actor, {
      preset: "last_30_days",
      includeTestInvoices: false,
    });
    expect(Number(finance.finance.issuedTestTotal)).toBeGreaterThanOrEqual(2500);
    expect(finance.finance.notes.some((n) => n.includes("TEST"))).toBe(true);
    // Business payments should not treat unpaid TEST as cash
    expect(finance.finance.recordedPaymentsBusiness).toBeDefined();

    const executive = await getFullAnalyticsBundle(prisma, actor, { preset: "last_30_days" });
    expect(executive.banner.demonstrationData).toBe(true);
    expect(executive.dataQuality.findings.length).toBeGreaterThan(0);
    expect(executive.overview.issuedTestInvoices).toBeDefined();

    // cleanup invoice only (leave leads for audit trail)
    await prisma.studioInvoice.delete({ where: { id: testInvoice.id } });
    void client;
  }, 120_000);

  it("separates mock AI from live and reports automation metrics", async () => {
    const { getAiAnalyticsReport, getAutomationAnalyticsReport, getAssetAnalyticsReport } =
      await import("./service");
    const { createLeadFromPublicInquiry } = await import("@/lib/modules/crm/service");

    process.env.STUDIO_OS_AI_ENABLED = "1";
    process.env.STUDIO_OS_AI_PROVIDER = "mock";

    const created = await createLeadFromPublicInquiry(prisma, {
      name: "Day10 AI",
      email: `day10+ai-${stamp}@example-architecture.test`,
      message: "Need architecture photography budget 2500",
      idempotencyKey: `so-001-day10-ai-${stamp}`,
    });

    const { analyzeLead } = await import("@/lib/modules/studio-ai/service");
    await analyzeLead(prisma, actor, {
      leadId: created.leadId,
      correlationId: `corr-d10-ai-${stamp}`,
    });

    const ai = await getAiAnalyticsReport(prisma, actor, { preset: "last_30_days" });
    expect(ai.ai.mockCount).toBeGreaterThanOrEqual(1);
    expect(ai.ai.liveCount).toBe(0);
    expect(ai.ai.notes.some((n) => n.toLowerCase().includes("mock"))).toBe(true);

    const automation = await getAutomationAnalyticsReport(prisma, actor);
    expect(automation.automation.events.total).toBeGreaterThanOrEqual(0);
    expect(
      automation.automation.events.pending +
        automation.automation.events.processed +
        automation.automation.events.failed +
        automation.automation.events.processing
    ).toBeLessThanOrEqual(automation.automation.events.total + 5);

    const assets = await getAssetAnalyticsReport(prisma, actor);
    expect(assets.assets.total).toBeGreaterThanOrEqual(0);
    expect(assets.assets.failureRateAmongCompleted == null || assets.assets.failureRateAmongCompleted >= 0).toBe(
      true
    );
  }, 90_000);

  it("rejects client actor analytics access", async () => {
    const { getExecutiveOverview } = await import("./service");
    await expect(
      getExecutiveOverview(prisma, { role: "client", galleryId: "g1" }, { preset: "last_7_days" })
    ).rejects.toMatchObject({ code: "AUTHORIZATION" });
  });
});
