/**
 * Day 7 DB integration — studio-os-dev only.
 * Dynamic imports avoid eager pdfkit/font FS deadlocks during Vite collect.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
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

describe.runIf(isDevTarget)("Day 7 collaboration chain (studio-os-dev)", () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();
  const actor = { role: "administrator" as const, subjectId: "day07" };
  let projectId = "";
  let galleryId = "";
  let deliveryToken = "";
  let exportDir = "";
  let mediaIds: string[] = [];
  let publishedRevision = 1;

  beforeAll(async () => {
    process.env.STUDIO_OS_ALLOW_R2_INGEST = "";
    const sharp = (await import("sharp")).default;
    const { createLeadFromPublicInquiry, updateLeadStatus } = await import(
      "@/lib/modules/crm/service"
    );
    const { convertQualifiedLead } = await import("@/lib/modules/crm/convert");
    const { ingestDirectory } = await import("@/lib/modules/assets/service");

    exportDir = await fs.mkdtemp(path.join(os.tmpdir(), "so-001-d7-"));
    for (let i = 0; i < 3; i++) {
      const buf = await sharp({
        create: {
          width: 900 + i * 50,
          height: 600,
          channels: 3,
          background: { r: 40 + i * 15, g: 35, b: 50 },
        },
      })
        .jpeg({ quality: 80 })
        .toBuffer();
      await fs.writeFile(path.join(exportDir, `d7-${i + 1}.jpg`), buf);
    }

    for (const t of [
      { slug: "retouched-images", name: "Retouched Images", type: "PER_IMAGE" as const, unitLabel: "image", defaultPrice: 75 },
      { slug: "creative-fee", name: "Creative Fee", type: "FLAT" as const, unitLabel: "project", defaultPrice: 500 },
      { slug: "photography-creative-services", name: "Photography Creative Services", type: "FLAT" as const, unitLabel: "project", defaultPrice: 250 },
      { slug: "travel", name: "Travel", type: "HOURLY" as const, unitLabel: "hour", defaultPrice: 75 },
      { slug: "cancellation-fee", name: "Cancellation Fee", type: "FLAT" as const, unitLabel: "project", defaultPrice: 250 },
    ]) {
      await prisma.studioServiceTemplate.upsert({
        where: { slug: t.slug },
        create: { ...t, isActive: true },
        update: { isActive: true, defaultPrice: t.defaultPrice },
      });
    }

    const created = await createLeadFromPublicInquiry(prisma, {
      name: "Alex Morgan",
      email: `alex+d7-${stamp}@example-architecture.test`,
      company: "Example Architecture LLC",
      message: "Commercial architecture photography — Day 7 collaboration",
      projectType: "Architecture / real estate",
      idempotencyKey: `so-001-day07-${stamp}`,
      correlationId: `corr-d7-${stamp}`,
    });
    await updateLeadStatus(prisma, actor, {
      leadId: created.leadId,
      to: "QUALIFIED",
      note: "Day 7 gate",
    });
    const converted = await convertQualifiedLead(prisma, actor, {
      leadId: created.leadId,
      projectTitle: `Commercial architecture photography — D7 ${stamp}`,
      workflowTemplate: "architecture_real_estate",
    });
    projectId = converted.convertedProjectId;

    await prisma.studioProject.update({
      where: { id: projectId },
      data: { totalImages: 3, shootDate: new Date() },
    });

    const ingest = await ingestDirectory(prisma, actor, {
      projectId,
      sourceDir: exportDir,
      execute: true,
      correlationId: `corr-d7-ing-${stamp}`,
    });
    expect(ingest.results.filter((r) => r.ok && r.created).length).toBe(3);
    mediaIds = ingest.results.filter((r) => r.ok).map((r) => (r as { assetId: string }).assetId);
    expect(mediaIds.length).toBe(3);
  }, 180_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (exportDir) await fs.rm(exportDir, { recursive: true, force: true });
  });

  it("publishes gallery and accepts client selections → approval", async () => {
    const {
      createGallery,
      publishGallery,
      updateSelections,
      decideGalleryApproval,
    } = await import("@/lib/modules/galleries");

    const gallery = await createGallery(prisma, actor, {
      projectId,
      title: "Day 7 Proof",
      mediaIds,
      correlationId: `corr-d7-gal-${stamp}`,
    });
    galleryId = gallery.id;
    expect(gallery.status).toBe("DRAFT");
    expect(gallery.media.length).toBe(3);

    const published = await publishGallery(prisma, actor, {
      galleryId,
      correlationId: `corr-d7-pub-${stamp}`,
    });
    expect(published.status).toBe("SENT");
    expect(published.accessCode).toBeTruthy();
    publishedRevision = published.revision;

    await updateSelections(prisma, {
      galleryId,
      selections: [
        { mediaId: mediaIds[0]!, selected: true },
        { mediaId: mediaIds[1]!, selected: true },
        { mediaId: mediaIds[2]!, selected: false, feedback: "skip" },
      ],
      submit: true,
      galleryFeedback: "Looks strong overall",
      actorId: `client:${galleryId}`,
    });

    const pending = await prisma.studioApproval.findFirst({
      where: { galleryId, kind: "GALLERY_SELECTION", status: "PENDING" },
    });
    expect(pending).toBeTruthy();

    await updateSelections(prisma, {
      galleryId,
      selections: [{ mediaId: mediaIds[0]!, selected: true }],
      submit: true,
      actorId: `client:${galleryId}`,
    });
    expect(
      await prisma.studioApproval.count({
        where: {
          galleryId,
          kind: "GALLERY_SELECTION",
          galleryRevision: published.revision,
        },
      })
    ).toBe(1);

    const decided = await decideGalleryApproval(prisma, actor, {
      galleryId,
      decision: "APPROVED",
      expectedRevision: published.revision,
      correlationId: `corr-d7-appr-${stamp}`,
    });
    expect(decided.status).toBe("APPROVED");
    const finalized = await prisma.studioGallery.findUnique({ where: { id: galleryId } });
    expect(finalized?.status).toBe("FINALIZED");
  }, 60_000);

  it("denies cross-gallery client authz", async () => {
    const { canReadResource } = await import("@/lib/shared/authz/roles");
    expect(
      canReadResource(
        { role: "client", galleryId },
        { type: "gallery", galleryId: "other-gallery-id" }
      )
    ).toBe(false);
    expect(
      canReadResource({ role: "client", galleryId }, { type: "gallery", galleryId })
    ).toBe(true);
  });

  it("builds local delivery package and streams by key", async () => {
    const {
      createDeliveryFromApprovedGallery,
      publishDeliveryPackage,
      getDeliveryByAccessToken,
    } = await import("@/lib/modules/delivery");
    const { resolveLocalAssetPath } = await import(
      "@/lib/modules/delivery/local-stream"
    );
    const { AppError } = await import("@/lib/shared/errors/app-error");

    const pkg = await createDeliveryFromApprovedGallery(prisma, actor, {
      galleryId,
      expectedRevision: publishedRevision,
    });
    expect(pkg.status).toBe("READY");
    expect(pkg.items.length).toBeGreaterThanOrEqual(2);

    const published = await publishDeliveryPackage(prisma, actor, pkg.id);
    expect(published.status).toBe("PUBLISHED");
    deliveryToken = published.accessToken;

    const byToken = await getDeliveryByAccessToken(prisma, deliveryToken);
    const key =
      byToken.items[0]!.media.derivatives.find((d) => d.kind === "WEB_FULL")?.r2Key ??
      byToken.items[0]!.media.r2KeyFull;
    expect(key).toBeTruthy();
    await expect(fs.access(await resolveLocalAssetPath(key!))).resolves.toBeUndefined();
    await expect(getDeliveryByAccessToken(prisma, "bad-token")).rejects.toBeInstanceOf(
      AppError
    );
  });

  it("enforces lifecycle gates then draft invoice + TEST PDF", async () => {
    const { ProjectService } = await import("@/lib/modules/projects/service");
    const {
      createDraftInvoiceFromProject,
      writeTestInvoicePdf,
      issueTestInvoice,
    } = await import("@/lib/modules/finance");
    const { resolveLocalAssetPath } = await import(
      "@/lib/modules/delivery/local-stream"
    );

    await prisma.studioProject.update({
      where: { id: projectId },
      data: { status: "PROOF_READY" },
    });

    await ProjectService.transitionStatus(prisma, actor, {
      projectId,
      to: "CLIENT_REVIEWING",
      source: "day07-test",
    });
    await ProjectService.transitionStatus(prisma, actor, {
      projectId,
      to: "FINAL_APPROVED",
      source: "day07-test",
    });
    await ProjectService.transitionStatus(prisma, actor, {
      projectId,
      to: "DELIVERED",
      source: "day07-test",
    });

    const invoice = await createDraftInvoiceFromProject(prisma, actor, {
      projectId,
      correlationId: `corr-d7-inv-${stamp}`,
    });
    expect(invoice.status).toBe("DRAFT");
    expect(invoice.notes).toContain("TEST");

    const withPdf = await writeTestInvoicePdf(prisma, actor, invoice.id);
    expect(withPdf.pdfStorageKey?.startsWith("studio-os/dev/")).toBe(true);
    await expect(
      fs.access(await resolveLocalAssetPath(withPdf.pdfStorageKey!))
    ).resolves.toBeUndefined();

    const issued = await issueTestInvoice(prisma, actor, { invoiceId: invoice.id });
    expect(issued.status).toBe("SENT");
    expect(issued.paymentInstructions).toContain("NOT PAYABLE");

    expect(await prisma.studioMedia.count({ where: { projectId } })).toBe(3);
  }, 60_000);
});

describe.runIf(!isDevTarget)("Day 7 collaboration (skipped)", () => {
  it("skips when not on studio-os-dev", () => {
    expect(isDevTarget).toBe(false);
  });
});
