import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getObjectBuffer, putObjectBuffer, signGet } from "@/lib/storage-r2";

export const BUSINESS_DOCUMENT_PREFIX = "accounting/business-documents/";

/**
 * Private object storage for business documents.
 * Production and configured environments use Cloudflare R2 with private objects.
 * Local development can use a private directory outside `public/` when
 * BUSINESS_ACCOUNTING_LOCAL_STORAGE=1 and NODE_ENV is not production.
 */
export function usesLocalStorage(): boolean {
  return (
    process.env.BUSINESS_ACCOUNTING_LOCAL_STORAGE === "1" &&
    process.env.NODE_ENV !== "production" &&
    process.env.VERCEL_ENV !== "production"
  );
}

function localRoot(): string {
  return path.join(process.cwd(), ".business-accounting-storage");
}

export function assertBusinessStorageKey(key: string): string {
  const clean = key.replace(/^\/+/, "");
  if (!clean.startsWith(BUSINESS_DOCUMENT_PREFIX) && !clean.startsWith("accounting/exports/")) {
    throw new Error("Storage key is outside the business document area.");
  }
  if (clean.includes("..") || clean.includes("\\")) {
    throw new Error("Invalid storage key.");
  }
  return clean;
}

function localPath(key: string): string {
  const clean = assertBusinessStorageKey(key);
  const resolved = path.resolve(localRoot(), clean);
  if (!resolved.startsWith(path.resolve(localRoot()) + path.sep)) {
    throw new Error("Invalid storage key.");
  }
  return resolved;
}

export function buildBusinessDocumentKey(fileName: string, area: "quarantine" | "documents" | "exports" | "imports" = "quarantine"): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const safe = fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 96) || "file";
  if (area === "exports") return `accounting/exports/${y}/${m}/${randomUUID()}-${safe}`;
  return `${BUSINESS_DOCUMENT_PREFIX}${area}/${y}/${m}/${randomUUID()}-${safe}`;
}

export async function putPrivateObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const clean = assertBusinessStorageKey(key);
  if (usesLocalStorage()) {
    const target = localPath(clean);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body, { mode: 0o600 });
    return;
  }
  await putObjectBuffer({ key: clean, body, contentType, access: "private" });
}

export async function getPrivateObject(key: string): Promise<Buffer> {
  const clean = assertBusinessStorageKey(key);
  if (usesLocalStorage()) {
    return readFile(localPath(clean));
  }
  return getObjectBuffer(clean);
}

export async function signedPrivateDownload(key: string, expiresIn = 120): Promise<string | null> {
  const clean = assertBusinessStorageKey(key);
  if (usesLocalStorage()) return null;
  const { url } = await signGet({ key: clean, expiresIn });
  return url;
}

export function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
