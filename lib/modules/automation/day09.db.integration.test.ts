/**
 * Day 9 DB integration — studio-os-dev only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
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

describe.runIf(isDevTarget)("Day 9 automation (studio-os-dev)", () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();
  const actor = { role: "administrator" as const, subjectId: "day09" };

  beforeAll(() => {
    process.env.STUDIO_OS_AUTOMATION_ENABLED = "1";
    process.env.STUDIO_OS_AUTOMATION_EMAIL_MODE = "mock";
    process.env.STUDIO_OS_AUTOMATION_WEBHOOK_MODE = "mock";
    process.env.STUDIO_OS_AUTOMATION_N8N_MODE = "mock";
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("Scenario A — lead.created → notification + idempotent reprocess", async () => {
    const { createLeadFromPublicInquiry } = await import("@/lib/modules/crm/service");
    const { processAutomationBatch } = await import("./engine");
    const { clearMockEmailDedupe, clearMockWebhookDedupe } = await import("./index");
    clearMockEmailDedupe();
    clearMockWebhookDedupe();

    const created = await createLeadFromPublicInquiry(prisma, {
      name: "Day09 Inquiry",
      email: `day09+inquiry-${stamp}@example-architecture.test`,
      message: "Synthetic Day 9 inquiry for automation verification.",
      projectType: "Architecture",
      idempotencyKey: `so-001-day09-a-${stamp}`,
      correlationId: `corr-d9-a-${stamp}`,
    });

    const event = await prisma.domainOutbox.findFirst({
      where: {
        eventType: "lead.created",
        aggregateId: created.leadId,
      },
    });
    expect(event).toBeTruthy();
    expect(event!.status).toBe("PENDING");

    await processAutomationBatch(prisma, 50);

    const run = await prisma.studioAutomationRun.findFirst({
      where: {
        outboxEventId: event!.id,
        workflowId: "new_lead_notify",
      },
    });
    expect(run?.status).toBe("SUCCEEDED");

    const notes = await prisma.studioNotification.count({
      where: {
        kind: "automation.notification",
        title: `new_inquiry:${created.leadId}`,
      },
    });
    expect(notes).toBe(1);

    await processAutomationBatch(prisma, 50);
    const notesAfter = await prisma.studioNotification.count({
      where: {
        kind: "automation.notification",
        title: `new_inquiry:${created.leadId}`,
      },
    });
    expect(notesAfter).toBe(1);
  }, 60_000);

  it("Scenario B — follow-up scanner idempotency", async () => {
    const { createLeadFromPublicInquiry, setFollowUpDate } = await import(
      "@/lib/modules/crm/service"
    );
    const { scanFollowUpsDue } = await import("./follow-up-scanner");
    const { processAutomationBatch } = await import("./engine");

    const created = await createLeadFromPublicInquiry(prisma, {
      name: "Day09 FollowUp",
      email: `day09+fu-${stamp}@example-architecture.test`,
      message: "Synthetic follow-up lead",
      idempotencyKey: `so-001-day09-b-${stamp}`,
      correlationId: `corr-d9-b-${stamp}`,
    });

    const past = new Date(Date.now() - 48 * 60 * 60 * 1000);
    await setFollowUpDate(prisma, actor, {
      leadId: created.leadId,
      followUpDate: past,
      correlationId: `corr-d9-b-fu-${stamp}`,
    });

    const firstScan = await scanFollowUpsDue(prisma);
    const emitted = firstScan.emitted.find((e) => e.leadId === created.leadId);
    expect(emitted?.created).toBe(true);

    const secondScan = await scanFollowUpsDue(prisma);
    const again = secondScan.emitted.find((e) => e.leadId === created.leadId);
    expect(again?.created).toBe(false);

    await processAutomationBatch(prisma, 50);
    const notes = await prisma.studioNotification.count({
      where: {
        kind: "automation.notification",
        title: { startsWith: `follow_up:${created.leadId}:` },
      },
    });
    expect(notes).toBe(1);
  }, 60_000);

  it("Scenario C — gallery.approved notifies without auto delivery", async () => {
    const { createLeadFromPublicInquiry, updateLeadStatus } = await import(
      "@/lib/modules/crm/service"
    );
    const { convertQualifiedLead } = await import("@/lib/modules/crm/convert");
    const {
      createGallery,
      publishGallery,
      updateSelections,
      decideGalleryApproval,
    } = await import("@/lib/modules/galleries/service");
    const { processAutomationBatch } = await import("./engine");

    const created = await createLeadFromPublicInquiry(prisma, {
      name: "Day09 Gallery",
      email: `day09+gal-${stamp}@example-architecture.test`,
      message: "Gallery approval automation",
      idempotencyKey: `so-001-day09-c-${stamp}`,
      correlationId: `corr-d9-c-${stamp}`,
    });
    await updateLeadStatus(prisma, actor, {
      leadId: created.leadId,
      to: "QUALIFIED",
      correlationId: `corr-d9-c-q-${stamp}`,
    });
    const converted = await convertQualifiedLead(prisma, actor, {
      leadId: created.leadId,
      projectTitle: `Day09 Gallery Project ${stamp}`,
      workflowTemplate: "architecture_real_estate",
      correlationId: `corr-d9-c-cv-${stamp}`,
    });

    const checksum = createHash("sha256")
      .update(`day09-gal-${stamp}`)
      .digest("hex");
    const media = await prisma.studioMedia.create({
      data: {
        projectId: converted.convertedProjectId,
        filename: `day09-${stamp}.jpg`,
        filenameBase: `day09-${stamp}`,
        r2KeyFull: `studio-os/dev/day09/${stamp}.jpg`,
        urlFull: `file://studio-os/dev/day09/${stamp}.jpg`,
        mimeType: "image/jpeg",
        byteSize: 1024,
        contentSha256: checksum,
        processingStatus: "READY",
      },
    });

    const gallery = await createGallery(prisma, actor, {
      projectId: converted.convertedProjectId,
      title: `Day09 Gallery ${stamp}`,
      mediaIds: [media.id],
      correlationId: `corr-d9-c-g-${stamp}`,
    });
    const published = await publishGallery(prisma, actor, {
      galleryId: gallery.id,
      correlationId: `corr-d9-c-p-${stamp}`,
    });

    await updateSelections(prisma, {
      galleryId: gallery.id,
      selections: [{ mediaId: media.id, selected: true }],
      submit: true,
      galleryFeedback: "Day 9 synthetic approval",
      actorId: `client:${gallery.id}`,
    });

    await decideGalleryApproval(prisma, actor, {
      galleryId: gallery.id,
      decision: "APPROVED",
      expectedRevision: published.revision,
      correlationId: `corr-d9-c-a-${stamp}`,
    });

    const event = await prisma.domainOutbox.findFirst({
      where: { eventType: "gallery.approved", aggregateId: gallery.id },
    });
    expect(event).toBeTruthy();

    await processAutomationBatch(prisma, 50);
    const run = await prisma.studioAutomationRun.findFirst({
      where: { outboxEventId: event!.id, workflowId: "gallery_approved_notify" },
    });
    expect(run?.status).toBe("SUCCEEDED");
    const meta = run?.resultMeta as { autoDelivery?: boolean } | null;
    expect(meta?.autoDelivery).toBe(false);

    const deliveries = await prisma.studioDeliveryPackage.count({
      where: { studioProjectId: converted.convertedProjectId },
    });
    expect(deliveries).toBe(0);
  }, 90_000);

  it("Scenario D — transient failure then recovery", async () => {
    const { publishBusinessEvent } = await import("./events/publish");
    const { processBusinessEvent, executeAutomationRun } = await import("./engine");

    const pub = await publishBusinessEvent(prisma, {
      eventType: "lead.created",
      entityType: "StudioLead",
      entityId: `synthetic-fail-${stamp}`,
      idempotencyKey: `lead.created:synthetic-fail-${stamp}`,
      producingModule: "automation.test",
      correlationId: `corr-d9-d-${stamp}`,
      payload: { synthetic: true },
    });

    // Seed runs without executing handlers yet
    await prisma.domainOutbox.update({
      where: { id: pub.eventId },
      data: { status: "PROCESSING", leaseUntil: new Date(Date.now() + 60_000) },
    });

    const result = await processBusinessEvent(prisma, pub.eventId);
    const runs = (result as { runs?: Array<{ id: string; workflowId: string; status: string }> })
      .runs;
    const run = runs?.find((r) => r.workflowId === "new_lead_notify");
    expect(run).toBeTruthy();

    // Reset and force transient failure
    await prisma.studioAutomationRun.update({
      where: { id: run!.id },
      data: {
        status: "PENDING",
        attemptCount: 0,
        completedAt: null,
        resultMeta: undefined,
        lastErrorCategory: null,
      },
    });

    const failed = await executeAutomationRun(prisma, run!.id, {
      forceTransientFailure: true,
    });
    expect(failed.status).toBe("RETRY_SCHEDULED");

    await prisma.studioAutomationRun.update({
      where: { id: run!.id },
      data: { status: "PENDING", nextRetryAt: new Date() },
    });
    const recovered = await executeAutomationRun(prisma, run!.id);
    expect(recovered.status).toBe("SUCCEEDED");

    const again = await executeAutomationRun(prisma, run!.id);
    expect(again.status).toBe("SUCCEEDED");
  }, 60_000);
});
