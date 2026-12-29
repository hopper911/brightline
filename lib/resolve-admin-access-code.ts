import fs from "fs";
import path from "path";
import { MIN_DEPLOYED_ADMIN_CODE_LENGTH } from "@/lib/admin-config";

/**
 * Reads ADMIN_ACCESS_CODE from .env-style files when `process.env` is empty.
 * Fixes nested-app dev: vars live in repo-root `.env.local` while `next dev` cwd is `brightline/`.
 * Strips inline `# comments` (same rule as dotenv for unquoted values).
 */
function parseEnvKey(content: string, key: string): string | undefined {
  for (const line of content.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    if (k !== key) continue;
    let val = t.slice(eq + 1).trim();
    if (!val.startsWith('"') && !val.startsWith("'")) {
      const hash = val.indexOf(" #");
      if (hash !== -1) val = val.slice(0, hash).trim();
    }
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    const out = val.trim();
    return out || undefined;
  }
  return undefined;
}

function isDeployed(): boolean {
  return process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV) || process.env.NODE_ENV === "production";
}

/**
 * The owner access code, or undefined when login must stay closed. There is no
 * default code, and deployed environments reject codes shorter than the minimum.
 */
export function resolveAdminAccessCode(): string | undefined {
  const fromEnv = process.env.ADMIN_ACCESS_CODE?.trim();
  if (fromEnv) {
    if (isDeployed() && fromEnv.length < MIN_DEPLOYED_ADMIN_CODE_LENGTH) {
      console.error("ADMIN_ACCESS_CODE is shorter than the minimum length. Admin login stays closed until it is updated.");
      return undefined;
    }
    return fromEnv;
  }

  if (isDeployed()) return undefined;

  const dirs = [process.cwd(), path.resolve(process.cwd(), "..")];
  const names = [".env.local", ".env.development.local", ".env"];
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      try {
        if (!fs.existsSync(full)) continue;
        const raw = fs.readFileSync(full, "utf8");
        const v = parseEnvKey(raw, "ADMIN_ACCESS_CODE");
        if (v) return v;
      } catch {
        /* ignore */
      }
    }
  }
  return undefined;
}
