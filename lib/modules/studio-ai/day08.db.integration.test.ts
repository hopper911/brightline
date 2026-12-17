/**
 * Day 8 DB integration — studio-os-dev only.
 * Dynamic imports avoid eager openai SDK FS deadlocks during Vite collect.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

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

describe.runIf(isDevTarget)("Day 8 studio AI (studio-os-dev)", () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();
  const actor = { role: "administrator" as const, subjectId: "day08" };
  let leadId = "";

  beforeAll(() => {
    process.env.STUDIO_OS_AI_ENABLED = "1";
    process.env.STUDIO_OS_AI_PROVIDER = "mock";
    process.env.STUDIO_OS_AI_ALLOW_LIVE_DEV = "";
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates synthetic lead and runs mock analysis + brief + review without auto-qualify", async () => {
    const { createLeadFromPublicInquiry, updateLeadStatus } = await import(
      "@/lib/modules/crm/service"
    );
    const { convertQualifiedLead } = await import("@/lib/modules/crm/convert");
    const { analyzeLead, generateProjectBrief, reviewExecution } = await import(
      "@/lib/modules/studio-ai/service"
    );

    const created = await createLeadFromPublicInquiry(prisma, {
      name: "Alex Morgan",
      email: `alex+d8-${stamp}@example-architecture.test`,
      company: "Example Architecture LLC",
      message:
        "Commercial architecture photography in Brooklyn — 25 edited photographs, budget USD 2500 for April 2026.",
      projectType: "Architecture / real estate",
      idempotencyKey: `so-001-day08-${stamp}`,
      correlationId: `corr-d8-${stamp}`,
    });
    leadId = created.leadId;

    const analysis = await analyzeLead(prisma, actor, {
      leadId,
      correlationId: `corr-d8-an-${stamp}`,
    });
    expect(analysis.status).toBe("SUCCEEDED");
    expect(analysis.provider).toBe("mock");
    expect(analysis.reviewStatus).toBe("PENDING_REVIEW");

    const brief = await generateProjectBrief(prisma, actor, {
      leadId,
      analysisExecutionId: analysis.id,
      correlationId: `corr-d8-br-${stamp}`,
    });
    expect(brief.status).toBe("SUCCEEDED");
    expect(brief.taskType).toBe("PROJECT_BRIEF");

    const reviewed = await reviewExecution(prisma, actor, {
      executionId: analysis.id,
      decision: "accept",
      acceptedFieldKeys: ["serviceType", "notesAppend"],
    });
    expect(reviewed.execution.reviewStatus).toBe("ACCEPTED");

    const leadAfter = await prisma.studioLead.findUniqueOrThrow({ where: { id: leadId } });
    expect(leadAfter.status).toBe("NEW");
    expect(leadAfter.serviceType).toBeTruthy();

    const briefReview = await reviewExecution(prisma, actor, {
      executionId: brief.id,
      decision: "edit",
      editedResult: {
        ...(brief.resultJson as object),
        projectTitle: "Edited Architecture Brief Title",
      },
      acceptedFieldKeys: ["projectTitle", "location", "workflowTemplate", "notesAppend"],
    });
    expect(briefReview.execution.reviewStatus).toBe("EDITED");
    expect(briefReview.convertPrefill?.projectTitle).toBeTruthy();

    await updateLeadStatus(prisma, actor, {
      leadId,
      to: "QUALIFIED",
      note: "Human qualification after AI assist",
    });
    const converted = await convertQualifiedLead(prisma, actor, {
      leadId,
      projectTitle: briefReview.convertPrefill?.projectTitle ?? `D8 Project ${stamp}`,
      location: briefReview.convertPrefill?.location ?? "NJ / NY metro",
      workflowTemplate: "architecture_real_estate",
    });
    expect(converted.convertedProjectId).toBeTruthy();

    const tasks = await prisma.studioTask.count({
      where: { studioProjectId: converted.convertedProjectId },
    });
    expect(tasks).toBeGreaterThan(0);
  }, 120_000);

  it("rejects unauthorized client AI execution", async () => {
    const { analyzeLead } = await import("@/lib/modules/studio-ai/service");
    const { AppError } = await import("@/lib/shared/errors/app-error");
    await expect(
      analyzeLead(prisma, { role: "client", galleryId: "g1" }, { leadId })
    ).rejects.toBeInstanceOf(AppError);
  });

  it("keeps CRM usable when AI disabled", async () => {
    const { analyzeLead } = await import("@/lib/modules/studio-ai/service");
    const { AppError } = await import("@/lib/shared/errors/app-error");
    process.env.STUDIO_OS_AI_ENABLED = "0";
    await expect(
      analyzeLead(prisma, actor, { leadId, forceRegenerate: true })
    ).rejects.toBeInstanceOf(AppError);
    process.env.STUDIO_OS_AI_ENABLED = "1";
    process.env.STUDIO_OS_AI_PROVIDER = "mock";
  });
});

describe.runIf(!isDevTarget)("Day 8 studio AI (skipped)", () => {
  it("skips when not on studio-os-dev", () => {
    expect(isDevTarget).toBe(false);
  });
});
