import type { DocumentScanStatus, DocumentStorageStatus } from "@prisma/client";

export type ScanDisposition = {
  scanStatus: DocumentScanStatus;
  scannedSha256: string | null;
  /** Checksum of the bytes currently referenced by the record. */
  sha256: string | null;
};

export type FileAudience = "owner" | "accountant";

export type FileAccessDecision = { allowed: true } | { allowed: false; status: 404 | 409; reason: string };

export const QUARANTINED_FILE_MESSAGE = "This file has not passed a malware scan and stays in quarantine.";
export const REJECTED_FILE_MESSAGE = "This file failed validation or the malware scan and cannot be downloaded.";

/** True only when the current bytes were scanned and found clean. */
export function scanCleared(file: ScanDisposition): boolean {
  return file.scanStatus === "CLEAN" && Boolean(file.sha256) && file.scannedSha256 === file.sha256;
}

/**
 * Single decision point for serving the current file of a business document.
 * Lifecycle (archived, available) never overrides the malware disposition.
 */
export function documentFileAccess(
  doc: ScanDisposition & { storageStatus: DocumentStorageStatus },
  audience: FileAudience
): FileAccessDecision {
  if (doc.storageStatus === "REJECTED" || doc.scanStatus === "INFECTED") {
    return { allowed: false, status: 409, reason: REJECTED_FILE_MESSAGE };
  }
  if (doc.storageStatus === "QUARANTINED" || !scanCleared(doc)) {
    return { allowed: false, status: 409, reason: QUARANTINED_FILE_MESSAGE };
  }
  if (audience === "accountant" && doc.storageStatus !== "AVAILABLE") {
    return { allowed: false, status: 404, reason: "Not found." };
  }
  if (doc.storageStatus !== "AVAILABLE" && doc.storageStatus !== "ARCHIVED") {
    return { allowed: false, status: 404, reason: "Not found." };
  }
  return { allowed: true };
}

/** Historical versions are owner-only and carry their own scan disposition. */
export function versionFileAccess(version: ScanDisposition, audience: FileAudience): FileAccessDecision {
  if (audience !== "owner") return { allowed: false, status: 404, reason: "Not found." };
  if (version.scanStatus === "INFECTED") {
    return { allowed: false, status: 409, reason: REJECTED_FILE_MESSAGE };
  }
  if (!scanCleared(version)) return { allowed: false, status: 409, reason: QUARANTINED_FILE_MESSAGE };
  return { allowed: true };
}

/** Restoring an archived document requires a clean scan of its current bytes. */
export function documentRestorable(doc: ScanDisposition & { storageStatus: DocumentStorageStatus }): boolean {
  return doc.storageStatus === "ARCHIVED" && scanCleared(doc);
}
