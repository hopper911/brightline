#!/usr/bin/env node
/**
 * Production migrations. Loads the owner connection from the login Keychain.
 * Refuses to read DATABASE_URL from repository env files.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const brightlineRoot = join(__dirname, "..");
const helper = join(__dirname, "keychain-secret.sh");

function keychain(service) {
  const result = spawnSync(helper, [service], { encoding: "utf8" });
  if (result.status !== 0) {
    console.error(`[db:migrate] Keychain lookup failed for ${service}`);
    process.exit(1);
  }
  return result.stdout;
}

if (process.env.BRIGHTLINE_PRODUCTION_MIGRATE !== "1") {
  console.error(
    "[db:migrate] Refusing to migrate. Set BRIGHTLINE_PRODUCTION_MIGRATE=1 to load the production owner connection from Keychain, or use npm run db:migrate:dev."
  );
  process.exit(1);
}

process.env.DATABASE_URL = keychain("brightline/production/owner/DATABASE_URL");
process.env.DIRECT_URL = keychain("brightline/production/owner/DIRECT_URL");

const prismaArgs = process.argv.slice(2);
if (prismaArgs.length === 0) {
  console.error("Usage: node scripts/prisma-with-local-env.mjs <prisma-args…>");
  process.exit(1);
}

const require = createRequire(import.meta.url);
const prismaPkgDir = dirname(require.resolve("prisma/package.json"));
const prismaMain = join(prismaPkgDir, "build/index.js");

const result = spawnSync(process.execPath, [prismaMain, ...prismaArgs], {
  cwd: brightlineRoot,
  stdio: "inherit",
  env: process.env,
});

process.exit(result.status ?? 1);
