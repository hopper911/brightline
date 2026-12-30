/**
 * Safe R2 hygiene autopilot — classify + optional quarantine of safe classes only.
 * Prefer local/direct R2 (Hobby-safe). Never hard-deletes. Never runs reorg moves.
 *
 *   npx tsx scripts/r2-hygiene-autopilot.ts --dry-run
 *   npx tsx scripts/r2-hygiene-autopilot.ts --execute --yes
 *   npx tsx scripts/r2-hygiene-autopilot.ts --execute --yes --acknowledge-truncated
 */

import { config } from "dotenv";

config({ path: ".env.production.local" });
const prodDatabaseUrl = process.env.DATABASE_URL;
const prodDirectUrl = process.env.DIRECT_URL;
config({ path: ".env.local", override: true });
if (prodDatabaseUrl) process.env.DATABASE_URL = prodDatabaseUrl;
if (prodDirectUrl) process.env.DIRECT_URL = prodDirectUrl;

import { buildMirotechMediaAudit } from "@/lib/admin-r2-mirotech-audit";
import { isAutoQuarantineClass } from "@/lib/admin-r2-hygiene-classify";
import { quarantineTargetKey } from "@/lib/admin-r2-hygiene";
import { collectReferencedR2KeysCached } from "@/lib/admin-r2-manager";
import { moveObject, putObjectBuffer } from "@/lib/storage-r2";
import type { R2VaultId } from "@/lib/r2-vaults-shared";

const BATCH = 30;
const PAUSE_MS = 2000;

function parseArgs() {
  const dryRun = process.argv.includes("--dry-run");
  const execute = process.argv.includes("--execute");
  const yes = process.argv.includes("--yes");
  const acknowledgeTruncated = process.argv.includes("--acknowledge-truncated");
  const maxKeysArg = process.argv.find((a) => a.startsWith("--max-keys="));
  const maxKeys = maxKeysArg ? Number(maxKeysArg.split("=")[1]) : 8000;
  return { dryRun, execute, yes, acknowledgeTruncated, maxKeys };
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const { dryRun, execute, yes, acknowledgeTruncated, maxKeys } = parseArgs();
  if (!dryRun && !execute) {
    console.error("Pass --dry-run or --execute");
    process.exit(1);
  }
  if (execute && !yes) {
    console.error("Pass --yes with --execute to confirm quarantine.");
    process.exit(1);
  }

  console.log(`Building Mirotech media audit (maxKeys=${maxKeys})…`);
  const audit = await buildMirotechMediaAudit({ maxKeys, kind: "all" });
  console.log(
    JSON.stringify(
      {
        scanned: audit.scanned,
        truncated: audit.truncated,
        counts: audit.hygieneCounts,
        actionableOrphans: audit.actionableOrphanCount,
        pairOfLive: audit.pairOfLiveCount,
        autoQuarantine: audit.autoQuarantineCount,
      },
      null,
      2
    )
  );

  if (audit.truncated && execute && !acknowledgeTruncated) {
    console.error(
      "Scan truncated — refuse --execute without --acknowledge-truncated (partial truth)."
    );
    process.exit(2);
  }

  const safe = audit.items.filter((i) => isAutoQuarantineClass(i.hygieneClass));
  console.log(`Safe auto-quarantine candidates: ${safe.length}`);
  for (const item of safe.slice(0, 40)) {
    console.log(`  [${item.hygieneClass}] ${item.vault} ${item.key} (${item.sizeLabel})`);
  }
  if (safe.length > 40) console.log(`  … +${safe.length - 40} more`);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const reportKey = `_trash/reports/${stamp}.json`;
  const report = {
    generatedAt: new Date().toISOString(),
    mode: execute ? "execute" : "dry-run",
    truncated: audit.truncated,
    scanned: audit.scanned,
    counts: audit.hygieneCounts,
    autoQuarantineKeys: safe.map((i) => ({
      key: i.key,
      vault: i.vault,
      class: i.hygieneClass,
      reason: i.hygieneReason,
    })),
  };

  try {
    await putObjectBuffer({
      key: reportKey,
      body: Buffer.from(JSON.stringify(report, null, 2), "utf8"),
      contentType: "application/json",
      vault: "brightline",
    });
    console.log(`Wrote report ${reportKey}`);
  } catch (err) {
    console.warn("Could not write report to R2:", err instanceof Error ? err.message : err);
  }

  if (dryRun || !execute) {
    console.log("Dry-run complete — no objects moved.");
    return;
  }

  const referenced = await collectReferencedR2KeysCached();
  let moved = 0;
  let failed = 0;

  for (let i = 0; i < safe.length; i += BATCH) {
    const batch = safe.slice(i, i + BATCH);
    console.log(`Quarantine batch ${i + 1}-${i + batch.length} / ${safe.length}`);
    for (const item of batch) {
      if (referenced.has(item.key)) {
        console.warn(`  SKIP referenced ${item.key}`);
        failed += 1;
        continue;
      }
      const destVault = item.vault as R2VaultId;
      const to = quarantineTargetKey(item.key);
      try {
        await moveObject(item.key, to, destVault);
        console.log(`  OK ${item.key} → ${to}`);
        moved += 1;
      } catch (err) {
        failed += 1;
        console.error(`  FAIL ${item.key}:`, err instanceof Error ? err.message : err);
      }
    }
    if (i + BATCH < safe.length) await sleep(PAUSE_MS);
  }

  console.log(JSON.stringify({ moved, failed }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
