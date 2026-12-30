/**
 * Genuine DB integration — studio-os-dev only.
 * Skips unless STUDIO_OS_DEV_ENDPOINT_ID matches DATABASE_URL host.
 * Synthetic data only; no truncate.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { createLeadFromPublicInquiry, updateLeadStatus } from "@/lib/modules/crm/service";
import { convertQualifiedLead } from "@/lib/modules/crm/convert";
import { generateProjectTasksFromTemplate } from "@/lib/modules/onboarding/generate-tasks";
import { ProjectService } from "@/lib/modules/projects/service";
import { SO_001 } from "@/lib/modules/crm/fixtures/so-001";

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
const productionBlocked = dbHost.includes("ep-icy-field-ahhobt3q");
const isDevTarget =
  Boolean(marker) &&
  dbHost.includes(marker) &&
  !productionBlocked;

describe.runIf(isDevTarget)("Day 5 DB integration (studio-os-dev)", () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();
  const email = `jordan+d5-${stamp}@example-architecture.test`;

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeAll(() => {
    expect(dbHost).toContain(marker);
    expect(productionBlocked).toBe(false);
  });

  it("creates → qualifies → converts with tasks + schedule; idempotent", async () => {
    const created = await createLeadFromPublicInquiry(prisma, {
      name: SO_001.lead.name,
      email,
      company: SO_001.lead.company,
      message: SO_001.lead.message,
      projectType: "Architecture / real estate",
      location: "Hoboken, NJ",
      budget: "$2500",
      idempotencyKey: `so-001-day05-${stamp}`,
      correlationId: `corr-d5-${stamp}`,
    });
    expect(created.created).toBe(true);

    const qualified = await updateLeadStatus(
      prisma,
      { role: "administrator", subjectId: "day05-integration" },
      {
        leadId: created.leadId,
        to: "QUALIFIED",
        note: "Synthetic Day 5 qualify",
        correlationId: `corr-d5-q-${stamp}`,
      }
    );
    expect(qualified.status).toBe("QUALIFIED");

    const converted = await convertQualifiedLead(
      prisma,
      { role: "administrator", subjectId: "day05-integration" },
      {
        leadId: created.leadId,
        projectTitle: `${SO_001.projectTitle} — D5 ${stamp}`,
        location: "Hoboken, NJ",
        productionDate: "2026-08-20",
        deliveryDate: "2026-09-10",
        workflowTemplate: "architecture_real_estate",
        correlationId: `corr-d5-c-${stamp}`,
      }
    );

    expect(converted.created).toBe(true);
    expect(converted.leadStatus).toBe("WON");

    const taskCount = await prisma.studioTask.count({
      where: { studioProjectId: converted.convertedProjectId },
    });
    const scheduleCount = await prisma.studioScheduleEvent.count({
      where: {
        studioProjectId: converted.convertedProjectId,
        kind: "SHOOT",
      },
    });
    expect(taskCount).toBe(10);
    expect(scheduleCount).toBe(1);

    const again = await generateProjectTasksFromTemplate(prisma, {
      projectId: converted.convertedProjectId,
      serviceType: "architecture_real_estate",
    });
    expect(again.created).toBe(false);

    const reconvert = await convertQualifiedLead(
      prisma,
      { role: "administrator", subjectId: "day05-integration" },
      { leadId: created.leadId }
    );
    expect(reconvert.created).toBe(false);

    const progress = await ProjectService.getProgress(
      prisma,
      converted.convertedProjectId
    );
    expect(progress.taskProgress.total).toBe(10);
    expect(progress.taskProgress.percent).toBe(0);

    const afterTasks = await prisma.studioTask.count({
      where: { studioProjectId: converted.convertedProjectId },
    });
    expect(afterTasks).toBe(10);
  }, 60_000);
});

describe.runIf(!isDevTarget)("Day 5 DB integration (skipped)", () => {
  it("skips when not on studio-os-dev", () => {
    expect(isDevTarget).toBe(false);
  });
});
