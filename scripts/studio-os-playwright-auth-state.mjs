#!/usr/bin/env node
/**
 * Day 12 — generate gitignored Playwright storage state for Studio OS admin.
 *
 * Usage (local only):
 *   source /tmp/day09-env.sh   # or .env.development.local with ADMIN_ACCESS_CODE
 *   node scripts/studio-os-playwright-auth-state.mjs
 *
 * Writes: e2e/.auth/admin.json (gitignored)
 * Does NOT embed credentials in the repository.
 * Does NOT create a production auth bypass.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import dotenv from "dotenv";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: join(root, ".env") });
dotenv.config({ path: join(root, ".env.local"), override: true });
dotenv.config({ path: join(root, ".env.development.local"), override: true });

const ADMIN_ACCESS_COOKIE = "admin_access";
const COOKIE_VERSION = "v1";
const MAX_AGE = 60 * 60 * 8;

function signingSecret() {
  const dedicated = process.env.ADMIN_SESSION_SECRET?.trim();
  if (dedicated && dedicated.length >= 32) return dedicated;
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    throw new Error("Refusing to mint admin session in production context");
  }
  const code = process.env.ADMIN_ACCESS_CODE?.trim();
  if (!code) throw new Error("ADMIN_ACCESS_CODE (or ADMIN_SESSION_SECRET) required");
  return createHmac("sha256", "brightline-admin-session-v1").update(code).digest("hex");
}

function createAdminSessionToken() {
  const secret = signingSecret();
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const nonce = randomBytes(16).toString("hex");
  const payload = `${COOKIE_VERSION}.${exp}.${nonce}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";
const token = createAdminSessionToken();
const outDir = join(root, "e2e", ".auth");
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "admin.json");

const storage = {
  cookies: [
    {
      name: ADMIN_ACCESS_COOKIE,
      value: token,
      domain: "127.0.0.1",
      path: "/",
      expires: Math.floor(Date.now() / 1000) + MAX_AGE,
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
    },
  ],
  origins: [
    {
      origin: baseURL,
      localStorage: [],
    },
  ],
};

writeFileSync(outPath, JSON.stringify(storage, null, 2));
console.log(
  JSON.stringify({
    ok: true,
    wrote: "e2e/.auth/admin.json",
    baseURL,
    note: "Client A/B gallery sessions require interactive login against synthetic galleries; see SO-001 docs.",
  })
);
