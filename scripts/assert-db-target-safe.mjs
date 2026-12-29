#!/usr/bin/env node
/**
 * Database target safety guard for Studio OS development.
 * Blocks migrate/seed/integration commands when DATABASE_URL / DIRECT_URL
 * resolve to the known Neon production endpoint.
 *
 * Usage:
 *   node scripts/assert-db-target-safe.mjs
 *   node scripts/assert-db-target-safe.mjs --require-dev-marker
 *
 * Env (optional):
 *   STUDIO_OS_ALLOW_PROD_DB=1  — emergency override (never for Day 5–14 automation)
 *   STUDIO_OS_DEV_ENDPOINT_ID — expected compute id substring (e.g. ep-xxxx)
 */
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import dotenv from "dotenv";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

// Prefer development overlay: .env → .env.local → .env.development.local
dotenv.config({ path: join(root, ".env") });
dotenv.config({ path: join(root, ".env.local"), override: true });
dotenv.config({ path: join(root, ".env.development.local"), override: true });

/** Known production Neon compute (brightline project, branch name "production"). */
const PRODUCTION_ENDPOINT_IDS = Object.freeze([
  "ep-icy-field-ahhobt3q",
  "ep-gentle-surf-axdeb8ho",
]);

const PRODUCTION_BRANCH_HINTS = Object.freeze([
  "br-broad-night-ahm7260a",
]);

function hostOf(urlStr) {
  if (!urlStr) return null;
  try {
    return new URL(urlStr.replace(/^prisma\+?/, "")).hostname;
  } catch {
    try {
      const m = String(urlStr).match(/@([^/?]+)/);
      return m ? m[1].replace(/:\d+$/, "") : null;
    } catch {
      return null;
    }
  }
}

function isProductionHost(host) {
  if (!host) return false;
  const h = host.toLowerCase();
  return (
    PRODUCTION_ENDPOINT_IDS.some((id) => h.includes(id)) ||
    PRODUCTION_BRANCH_HINTS.some((id) => h.includes(id))
  );
}

const args = new Set(process.argv.slice(2));
const databaseUrl = process.env.DATABASE_URL ?? "";
const directUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "";
const dbHost = hostOf(databaseUrl);
const directHost = hostOf(directUrl);

const report = {
  databaseHost: dbHost,
  directHost,
  blocked: false,
  reason: null,
};

if (process.env.STUDIO_OS_ALLOW_PROD_DB === "1") {
  console.warn(
    "[db-guard] WARNING: STUDIO_OS_ALLOW_PROD_DB=1 — production guard bypassed"
  );
} else if (isProductionHost(dbHost) || isProductionHost(directHost)) {
  report.blocked = true;
  report.reason =
    "DATABASE_URL/DIRECT_URL points at Neon production endpoint ep-icy-field-ahhobt3q (branch production). Refusing migrate/seed/integration.";
}

if (args.has("--require-dev-marker")) {
  const marker = process.env.STUDIO_OS_DEV_ENDPOINT_ID?.trim();
  if (!marker) {
    report.blocked = true;
    report.reason =
      (report.reason ? report.reason + " " : "") +
      "STUDIO_OS_DEV_ENDPOINT_ID is required for --require-dev-marker.";
  } else if (!dbHost?.includes(marker) || !directHost?.includes(marker)) {
    report.blocked = true;
    report.reason =
      (report.reason ? report.reason + " " : "") +
      `Connection host must include STUDIO_OS_DEV_ENDPOINT_ID=${marker}.`;
  }
}

console.log(
  `[db-guard] database=${dbHost ?? "(missing)"} direct=${directHost ?? "(missing)"}`
);

if (report.blocked) {
  console.error(`[db-guard] BLOCKED: ${report.reason}`);
  process.exit(2);
}

console.log("[db-guard] OK — non-production target");
process.exit(0);
