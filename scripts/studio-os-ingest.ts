/**
 * Studio OS Day 6 — local Lightroom export ingest CLI.
 *
 *   npm run studio-os:ingest -- --project <id> --source <dir> --dry-run
 *   npm run studio-os:ingest -- --project <id> --source <dir> --execute
 *
 * Default storage: .studio-os-local-storage (no production R2 writes).
 * Requires db:guard / STUDIO_OS_DEV_ENDPOINT_ID.
 */
import { PrismaClient } from "@prisma/client";
import { ingestDirectory } from "../lib/modules/assets/service";

function arg(name: string) {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function hasFlag(name: string) {
  return process.argv.includes(name);
}

async function main() {
  const projectId = arg("--project");
  const source = arg("--source");
  const dryRun = hasFlag("--dry-run");
  const execute = hasFlag("--execute");
  const recursive = hasFlag("--recursive");

  if (!projectId || !source) {
    console.error(
      "Usage: npm run studio-os:ingest -- --project <id> --source <dir> (--dry-run | --execute) [--recursive]"
    );
    process.exit(1);
  }
  if (!dryRun && !execute) {
    console.error("Refuse to run without --dry-run or --execute");
    process.exit(1);
  }

  const host = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? "").hostname;
    } catch {
      return "";
    }
  })();
  const marker = process.env.STUDIO_OS_DEV_ENDPOINT_ID ?? "";
  if (!marker || !host.includes(marker) || host.includes("ep-icy-field")) {
    console.error("[ingest] BLOCKED: DATABASE_URL must target studio-os-dev");
    process.exit(2);
  }

  const prisma = new PrismaClient();
  try {
    const result = await ingestDirectory(
      prisma,
      { role: "administrator", subjectId: "cli-ingest" },
      {
        projectId,
        sourceDir: source,
        dryRun,
        execute,
        recursive,
        correlationId: `ingest-cli-${Date.now()}`,
      }
    );
    console.log(JSON.stringify(result, null, 2));
    if (result.mode === "execute") {
      const failed = result.results.filter((r) => !r.ok);
      if (failed.length) process.exit(1);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
