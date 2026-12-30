-- Studio OS Day 6 — asset pipeline foundations (ADDITIVE / SAFE NULLABLE)
-- Apply only on verified isolated development database (studio-os-dev).
-- DO NOT apply to production without gated review.
--
-- Also reconciles Day 5 manual StudioLead.legacyLeadId drift (IF NOT EXISTS).

-- 1) Reconcile legacyLeadId (may already exist on studio-os-dev from manual ALTER)
ALTER TABLE "StudioLead" ADD COLUMN IF NOT EXISTS "legacyLeadId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "StudioLead_legacyLeadId_key" ON "StudioLead"("legacyLeadId");

-- 2) Processing status enum
DO $$ BEGIN
  CREATE TYPE "StudioMediaProcessingStatus" AS ENUM (
    'PENDING',
    'UPLOADING',
    'UPLOADED',
    'PROCESSING',
    'READY',
    'FAILED'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3) StudioMedia: allow pending records before storage verification
ALTER TABLE "StudioMedia" ALTER COLUMN "r2KeyFull" DROP NOT NULL;
ALTER TABLE "StudioMedia" ALTER COLUMN "urlFull" DROP NOT NULL;

ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "mimeType" TEXT;
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "byteSize" INTEGER;
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "contentSha256" TEXT;
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "captureAt" TIMESTAMP(3);
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "processingStatus" "StudioMediaProcessingStatus" NOT NULL DEFAULT 'PENDING';
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "processingAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "processingError" TEXT;
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "lastProcessedAt" TIMESTAMP(3);
ALTER TABLE "StudioMedia" ADD COLUMN IF NOT EXISTS "uploadBatchId" TEXT;

-- Existing rows with storage keys are treated as READY if they already have r2KeyFull
UPDATE "StudioMedia"
SET "processingStatus" = 'READY'
WHERE "r2KeyFull" IS NOT NULL
  AND "r2KeyFull" <> ''
  AND "processingStatus" = 'PENDING';

CREATE UNIQUE INDEX IF NOT EXISTS "StudioMedia_projectId_contentSha256_key"
  ON "StudioMedia"("projectId", "contentSha256");

CREATE INDEX IF NOT EXISTS "StudioMedia_processingStatus_idx"
  ON "StudioMedia"("processingStatus");

CREATE INDEX IF NOT EXISTS "StudioMedia_uploadBatchId_idx"
  ON "StudioMedia"("uploadBatchId");
