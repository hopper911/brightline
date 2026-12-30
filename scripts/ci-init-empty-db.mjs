#!/usr/bin/env node
/**
 * Initialize an empty local/CI database from the current Prisma schema.
 *
 * Historical migrations cannot be replayed from empty: 
 * 20260210190000_contracts_forms_studio alters StudioProject before
 * 20260402210000_add_studio_project_cms creates it. Production migration
 * files are left unchanged. This script is limited to empty localhost
 * databases used by CI and isolated verification.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PRODUCTION_IDS = ["ep-icy-field-ahhobt3q", "ep-gentle-surf-axdeb8ho", "br-broad-night-ahm7260a"];

function fail(message) {
  console.error(`[ci-init-db] ${message}`);
  process.exit(2);
}

function withLocalUser(raw) {
  const parsed = new URL(raw);
  if (!parsed.username) {
    parsed.username = process.env.PGUSER || process.env.USER || "";
  }
  return parsed.toString();
}

const databaseUrl = withLocalUser(process.env.DATABASE_URL ?? "");
const directUrl = withLocalUser(process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "");
if (!process.env.DATABASE_URL) fail("DATABASE_URL is required.");

for (const value of [databaseUrl, directUrl]) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    fail("DATABASE_URL or DIRECT_URL is not a valid URL.");
  }
  if (PRODUCTION_IDS.some((id) => parsed.hostname.includes(id))) {
    fail("Refusing a production database endpoint.");
  }
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) {
    fail("CI database initialization is limited to a local PostgreSQL server.");
  }
  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, "").split("/")[0] ?? "");
  if (!/^brightline_ci([A-Za-z0-9_]*)$/.test(databaseName)) {
    fail("CI database initialization requires a database name that starts with brightline_ci.");
  }
}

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

const schemaSql = execFileSync(
  "npx",
  ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", join(root, "prisma/schema.prisma"), "--script"],
  { cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl }, encoding: "utf8" }
);
execFileSync("psql", [directUrl, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-1"], {
  input: schemaSql,
  encoding: "utf8",
});
console.log("[ci-init-db] Applied current Prisma schema.");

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
console.log(`[ci-init-db] Recorded ${names.length} migrations as applied.`);

const drift = execFileSync(
  "npx",
  ["prisma", "migrate", "diff", "--from-url", directUrl, "--to-schema-datamodel", join(root, "prisma/schema.prisma"), "--exit-code"],
  { cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl }, encoding: "utf8" }
);
console.log(drift.trim() || "[ci-init-db] Schema matches prisma/schema.prisma.");
