-- Additive: per-file malware scan disposition, independent of document lifecycle status.
-- Existing rows default to NOT_SCANNED. No scan result is inferred for historical files.

CREATE TYPE "DocumentScanStatus" AS ENUM ('NOT_SCANNED', 'CLEAN', 'INFECTED', 'FAILED', 'UNAVAILABLE');

ALTER TABLE "BusinessDocument"
  ADD COLUMN "scanStatus" "DocumentScanStatus" NOT NULL DEFAULT 'NOT_SCANNED',
  ADD COLUMN "scannedSha256" TEXT,
  ADD COLUMN "scannedAt" TIMESTAMP(3);

ALTER TABLE "BusinessDocumentVersion"
  ADD COLUMN "scanStatus" "DocumentScanStatus" NOT NULL DEFAULT 'NOT_SCANNED',
  ADD COLUMN "scannedSha256" TEXT,
  ADD COLUMN "scannedAt" TIMESTAMP(3);

ALTER TABLE "TransactionImportBatch"
  ADD COLUMN "scanStatus" "DocumentScanStatus" NOT NULL DEFAULT 'NOT_SCANNED',
  ADD COLUMN "scannedSha256" TEXT,
  ADD COLUMN "scannedAt" TIMESTAMP(3);
