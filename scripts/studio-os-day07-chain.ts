/**
 * Day 7 SO-001 chain (studio-os-dev): ingest → gallery → selection → approval →
 * local delivery → draft/TEST invoice. No Stripe / no production Spaces.
 *
 * Usage (from brightline/):
 *   node scripts/assert-db-target-safe.mjs --require-dev-marker
 *   npx tsx scripts/studio-os-day07-chain.ts
 */
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { createLeadFromPublicInquiry, updateLeadStatus } from "../lib/modules/crm/service";
import { convertQualifiedLead } from "../lib/modules/crm/convert";
import { ingestDirectory } from "../lib/modules/assets/service";
import {
  createGallery,
  publishGallery,
  updateSelections,
  decideGalleryApproval,
} from "../lib/modules/galleries";
import {
  createDeliveryFromApprovedGallery,
  publishDeliveryPackage,
  getDeliveryByAccessToken,
} from "../lib/modules/delivery";
import { resolveLocalAssetPath } from "../lib/modules/delivery/local-stream";
import {
  createDraftInvoiceFromProject,
  writeTestInvoicePdf,
  issueTestInvoice,
} from "../lib/modules/finance";
import { ProjectService } from "../lib/modules/projects/service";

function hostOf(url: string | undefined) {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

async function main() {
  const dbHost = hostOf(process.env.DATABASE_URL);
  const marker = process.env.STUDIO_OS_DEV_ENDPOINT_ID?.trim() || "";
  if (!marker || !dbHost.includes(marker) || dbHost.includes("ep-icy-field")) {
    throw new Error(`Refusing to run: DB host ${dbHost} is not studio-os-dev`);
  }

  process.env.STUDIO_OS_ALLOW_R2_INGEST = "";
  const prisma = new PrismaClient();
  const stamp = Date.now();
  const actor = { role: "administrator" as const, subjectId: "day07-chain" };
  const exportDir = await fs.mkdtemp(path.join(os.tmpdir(), "so-001-d7-chain-"));

  try {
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
      email: `alex+d7chain-${stamp}@example-architecture.test`,
      company: "Example Architecture LLC",
      message: "Commercial architecture photography — Day 7 chain",
      projectType: "Architecture / real estate",
      idempotencyKey: `so-001-day07-chain-${stamp}`,
      correlationId: `corr-d7c-${stamp}`,
    });
    await updateLeadStatus(prisma, actor, {
      leadId: created.leadId,
      to: "QUALIFIED",
      note: "Day 7 chain",
    });
    const converted = await convertQualifiedLead(prisma, actor, {
      leadId: created.leadId,
      projectTitle: `Commercial architecture photography — D7C ${stamp}`,
      workflowTemplate: "architecture_real_estate",
    });
    const projectId = converted.convertedProjectId;
    await prisma.studioProject.update({
      where: { id: projectId },
      data: { totalImages: 3, shootDate: new Date() },
    });

    const ingest = await ingestDirectory(prisma, actor, {
      projectId,
      sourceDir: exportDir,
      execute: true,
    });
    const mediaIds = ingest.results.filter((r) => r.ok).map((r) => (r as { assetId: string }).assetId);
    if (mediaIds.length !== 3) throw new Error(`Expected 3 assets, got ${mediaIds.length}`);

    const gallery = await createGallery(prisma, actor, {
      projectId,
      title: "Day 7 Proof",
      mediaIds,
    });
    const published = await publishGallery(prisma, actor, { galleryId: gallery.id });
    if (!published.accessCode) throw new Error("Missing access code");

    await updateSelections(prisma, {
      galleryId: gallery.id,
      selections: [
        { mediaId: mediaIds[0]!, selected: true },
        { mediaId: mediaIds[1]!, selected: true },
        { mediaId: mediaIds[2]!, selected: false },
      ],
      submit: true,
      galleryFeedback: "Looks strong",
      actorId: `client:${gallery.id}`,
    });

    await decideGalleryApproval(prisma, actor, {
      galleryId: gallery.id,
      decision: "APPROVED",
      expectedRevision: published.revision,
    });

    const pkg = await createDeliveryFromApprovedGallery(prisma, actor, {
      galleryId: gallery.id,
      expectedRevision: published.revision,
    });
    const pubPkg = await publishDeliveryPackage(prisma, actor, pkg.id);
    const byToken = await getDeliveryByAccessToken(prisma, pubPkg.accessToken);
    const key =
      byToken.items[0]!.media.derivatives.find((d) => d.kind === "WEB_FULL")?.r2Key ??
      byToken.items[0]!.media.r2KeyFull;
    if (!key) throw new Error("Missing delivery media key");
    await resolveLocalAssetPath(key);

    await prisma.studioProject.update({
      where: { id: projectId },
      data: { status: "PROOF_READY" },
    });
    await ProjectService.transitionStatus(prisma, actor, {
      projectId,
      to: "CLIENT_REVIEWING",
      source: "day07-chain",
    });
    await ProjectService.transitionStatus(prisma, actor, {
      projectId,
      to: "FINAL_APPROVED",
      source: "day07-chain",
    });
    await ProjectService.transitionStatus(prisma, actor, {
      projectId,
      to: "DELIVERED",
      source: "day07-chain",
    });

    const invoice = await createDraftInvoiceFromProject(prisma, actor, { projectId });
    const withPdf = await writeTestInvoicePdf(prisma, actor, invoice.id);
    const issued = await issueTestInvoice(prisma, actor, { invoiceId: invoice.id });

    const summary = {
      ok: true,
      projectId,
      galleryId: gallery.id,
      accessCode: published.accessCode,
      deliveryToken: pubPkg.accessToken,
      invoiceId: issued.id,
      invoiceStatus: issued.status,
      pdfStorageKey: withPdf.pdfStorageKey,
      assetCount: 3,
      commercialTargetImages: 25,
    };
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await prisma.$disconnect();
    await fs.rm(exportDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
