#!/usr/bin/env node
/**
 * Reproducible bootstrap for a new local development database.
 *
 * The committed migration history cannot be replayed from an empty database:
 * 20260210190000_contracts_forms_studio alters "StudioProject", which
 * 20260402210000_add_studio_project_cms creates later. Historical migration
 * files are left unchanged. This script instead:
 *
 *   1. Refuses production targets and any database outside localhost whose name
 *      does not start with brightline_business_accounting_.
 *   2. Builds the schema from commit 06e9c0e, before the accounting migration.
 *   3. Applies prisma/migrations/20261221190000_business_accounting_center.
 *   4. Records every migration as applied in _prisma_migrations so later
 *      `prisma migrate deploy` runs see a consistent history.
 *
 * Usage:
 *   DATABASE_URL=postgresql://user@localhost:5432/brightline_business_accounting_x \
 *   DIRECT_URL=postgresql://user@localhost:5432/brightline_business_accounting_x \
 *   STUDIO_OS_DEV_ENDPOINT_ID=localhost \
 *   node scripts/bootstrap-business-accounting-dev-db.mjs
 */
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE_COMMIT = "06e9c0e";
const ACCOUNTING_MIGRATION = "20261221190000_business_accounting_center";
const PRODUCTION_IDS = ["ep-icy-field-ahhobt3q", "ep-gentle-surf-axdeb8ho", "br-broad-night-ahm7260a"];

function fail(message) {
  console.error(`[bootstrap] ${message}`);
  process.exit(2);
}

const databaseUrl = process.env.DATABASE_URL ?? "";
const directUrl = process.env.DIRECT_URL ?? databaseUrl;
if (!databaseUrl) fail("DATABASE_URL is required.");

for (const value of [databaseUrl, directUrl]) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    fail("DATABASE_URL or DIRECT_URL is not a valid URL.");
  }
  if (PRODUCTION_IDS.some((id) => parsed.hostname.includes(id))) fail("Refusing a production database endpoint.");
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) fail("Bootstrap is limited to a local PostgreSQL server.");
  const name = parsed.pathname.replace(/^\//, "");
  if (!name.startsWith("brightline_business_accounting_")) {
    fail("Target database name must start with brightline_business_accounting_.");
  }
}

execFileSync("node", [join(root, "scripts/assert-db-target-safe.mjs"), "--require-dev-marker"], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});

function psql(sql, { file = false } = {}) {
  const args = [directUrl, "-v", "ON_ERROR_STOP=1", "-X", "-q"];
  if (file) args.push("-1", "-f", sql);
  else args.push("-Atc", sql);
  return execFileSync("psql", args, { encoding: "utf8" });
}

const tableCount = Number(
  psql("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'").trim()
);
if (tableCount > 0) fail(`Target database already contains ${tableCount} tables. Use an empty database.`);

const temp = mkdtempSync(join(tmpdir(), "brightline-bootstrap-"));
const baseSchema = join(temp, "base-schema.prisma");
const baseSql = join(temp, "base-schema.sql");
writeFileSync(baseSchema, execFileSync("git", ["show", `${BASE_COMMIT}:prisma/schema.prisma`], { cwd: root, encoding: "utf8" }));

const baseline = execFileSync(
  "npx",
  ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", baseSchema, "--script"],
  { cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl }, encoding: "utf8" }
);
writeFileSync(baseSql, baseline);
psql(baseSql, { file: true });
console.log(`[bootstrap] Applied baseline schema from ${BASE_COMMIT}.`);

const accountingSql = join(root, "prisma/migrations", ACCOUNTING_MIGRATION, "migration.sql");
if (!existsSync(accountingSql)) fail("Accounting migration file is missing.");
psql(accountingSql, { file: true });
console.log(`[bootstrap] Applied ${ACCOUNTING_MIGRATION}.`);

psql(`
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
);
`);

const migrationsDir = join(root, "prisma/migrations");
const names = readdirSync(migrationsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(migrationsDir, entry.name, "migration.sql")))
  .map((entry) => entry.name)
  .sort();

for (const name of names) {
  const checksum = createHash("sha256").update(readFileSync(join(migrationsDir, name, "migration.sql"))).digest("hex");
  const escaped = name.replace(/'/g, "''");
  psql(
    `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
     SELECT '${randomUUID()}', '${checksum}', now(), '${escaped}', 1
     WHERE NOT EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE "migration_name" = '${escaped}')`
  );
}
console.log(`[bootstrap] Recorded ${names.length} migrations as applied.`);

const status = execFileSync("npx", ["prisma", "migrate", "status"], {
  cwd: root,
  env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl },
  encoding: "utf8",
});
console.log(status.trim());

const drift = execFileSync(
  "npx",
  ["prisma", "migrate", "diff", "--from-url", directUrl, "--to-schema-datamodel", join(root, "prisma/schema.prisma"), "--exit-code"],
  { cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl }, encoding: "utf8" }
);
console.log(drift.trim() || "[bootstrap] Schema matches prisma/schema.prisma.");
console.log("[bootstrap] Complete.");
