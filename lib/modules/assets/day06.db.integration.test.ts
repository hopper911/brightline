/**
 * Day 6 DB + local-storage integration — studio-os-dev only.
 * Does not write to production R2 (STUDIO_OS_ALLOW_R2_INGEST unset).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { createLeadFromPublicInquiry, updateLeadStatus } from "@/lib/modules/crm/service";
import { convertQualifiedLead } from "@/lib/modules/crm/convert";
import {
  ingestDirectory,
  ingestLocalImage,
  listProjectAssets,
} from "@/lib/modules/assets/service";
import { localStorageRoot } from "@/lib/modules/assets/storage";
import { AppError } from "@/lib/shared/errors/app-error";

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

describe.runIf(isDevTarget)("Day 6 asset ingest (studio-os-dev + local storage)", () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();
  let projectId = "";
  let exportDir = "";

  beforeAll(async () => {
    process.env.STUDIO_OS_ALLOW_R2_INGEST = "";
    exportDir = await fs.mkdtemp(path.join(os.tmpdir(), "so-001-export-"));
    for (let i = 0; i < 3; i++) {
      const buf = await sharp({
        create: {
          width: 1000 + i * 100,
          height: 700,
          channels: 3,
          background: { r: 30 + i * 20, g: 30, b: 40 },
        },
      })
        .jpeg({ quality: 85 })
        .toBuffer();
      await fs.writeFile(path.join(exportDir, `so001-${i + 1}.jpg`), buf);
    }

    const created = await createLeadFromPublicInquiry(prisma, {
      name: "Alex Morgan",
      email: `alex+d6-${stamp}@example-architecture.test`,
      company: "Example Architecture LLC",
      message: "Commercial architecture photography — 25 edited photographs",
      projectType: "Architecture / real estate",
      idempotencyKey: `so-001-day06-${stamp}`,
      correlationId: `corr-d6-${stamp}`,
    });
    await updateLeadStatus(
      prisma,
      { role: "administrator", subjectId: "day06" },
      { leadId: created.leadId, to: "QUALIFIED", note: "Day 6 asset gate" }
    );
    const converted = await convertQualifiedLead(
      prisma,
      { role: "administrator", subjectId: "day06" },
      {
        leadId: created.leadId,
        projectTitle: `Commercial architecture photography — D6 ${stamp}`,
        workflowTemplate: "architecture_real_estate",
      }
    );
    projectId = converted.convertedProjectId;
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
    if (exportDir) await fs.rm(exportDir, { recursive: true, force: true });
  });

  it("dry-run plans files without creating records", async () => {
    const before = await prisma.studioMedia.count({ where: { projectId } });
    const plan = await ingestDirectory(
      prisma,
      { role: "administrator", subjectId: "day06" },
      { projectId, sourceDir: exportDir, dryRun: true }
    );
    expect(plan.mode).toBe("dry-run");
    expect(plan.planned).toBe(3);
    expect(plan.backend).toBe("local");
    const after = await prisma.studioMedia.count({ where: { projectId } });
    expect(after).toBe(before);
  });

  it("executes ingest → READY derivatives + duplicate prevention", async () => {
    const first = await ingestDirectory(
      prisma,
      { role: "administrator", subjectId: "day06" },
      {
        projectId,
        sourceDir: exportDir,
        execute: true,
        correlationId: `corr-d6-ing-${stamp}`,
      }
    );
    expect(first.mode).toBe("execute");
    expect(first.results.every((r) => r.ok)).toBe(true);
    expect(first.results.filter((r) => r.ok && r.created).length).toBe(3);

    const listed = await listProjectAssets(
      prisma,
      { role: "administrator" },
      { projectId }
    );
    expect(listed.total).toBe(3);
    expect(listed.counts.READY).toBe(3);

    for (const asset of listed.assets) {
      expect(asset.processingStatus).toBe("READY");
      expect(asset.derivatives.some((d) => d.kind === "THUMB")).toBe(true);
      expect(asset.derivatives.some((d) => d.kind === "WEB_FULL")).toBe(true);
      expect(asset.r2KeyFull?.startsWith("studio-os/dev/")).toBe(true);
      const localPath = path.join(localStorageRoot(), asset.r2KeyFull!);
      await expect(fs.access(localPath)).resolves.toBeUndefined();
    }

    const again = await ingestDirectory(
      prisma,
      { role: "administrator", subjectId: "day06" },
      { projectId, sourceDir: exportDir, execute: true }
    );
    expect(again.results.every((r) => r.ok && r.duplicate)).toBe(true);
    expect(await prisma.studioMedia.count({ where: { projectId } })).toBe(3);
  }, 120_000);

  it("rejects unauthorized client ingest", async () => {
    await expect(
      ingestLocalImage(
        prisma,
        { role: "client", galleryId: "g1" },
        {
          projectId,
          filePath: path.join(exportDir, "so001-1.jpg"),
          sourceRoot: exportDir,
          skipStableCheck: true,
        }
      )
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe.runIf(!isDevTarget)("Day 6 asset ingest (skipped)", () => {
  it("skips when not on studio-os-dev", () => {
    expect(isDevTarget).toBe(false);
  });
});
