import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { deleteAccountingObject, getAccountingObject, putAccountingObject, signAccountingGet } from "./accounting-r2";

export const BUSINESS_DOCUMENT_PREFIX = "accounting/business-documents/";

/**
 * Private object storage for business documents.
 * Local development can use a private directory outside `public/` when
 * BUSINESS_ACCOUNTING_LOCAL_STORAGE=1 and the process is not production.
 * Every other environment uses the dedicated private accounting bucket.
 * The public photography bucket is never used for these objects.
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
  const allowed =
    clean.startsWith(BUSINESS_DOCUMENT_PREFIX) ||
    clean.startsWith("accounting/exports/") ||
    clean.startsWith("accounting/receipts/") ||
    clean.startsWith("accounting/documents/");
  if (!allowed) {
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
  await putAccountingObject(clean, body, contentType);
}

export async function getPrivateObject(key: string): Promise<Buffer> {
  const clean = assertBusinessStorageKey(key);
  if (usesLocalStorage()) {
    return readFile(localPath(clean));
  }
  return getAccountingObject(clean);
}

export async function signedPrivateDownload(key: string, expiresIn = 120): Promise<string | null> {
  const clean = assertBusinessStorageKey(key);
  if (usesLocalStorage()) return null;
  return signAccountingGet(clean, expiresIn);
}

export async function deletePrivateObject(key: string): Promise<void> {
  const clean = assertBusinessStorageKey(key);
  if (usesLocalStorage()) {
    await unlink(localPath(clean)).catch(() => undefined);
    return;
  }
  await deleteAccountingObject(clean);
}

export function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
