-- Studio OS Day 7 — client collaboration, delivery, approval (ADDITIVE)
-- Apply only on verified isolated development database (studio-os-dev).
-- DO NOT apply to production without gated review.

-- StudioGallery extensions
ALTER TABLE "StudioGallery" ADD COLUMN IF NOT EXISTS "clientId" TEXT;
ALTER TABLE "StudioGallery" ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "StudioGallery" ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);
ALTER TABLE "StudioGallery" ADD COLUMN IF NOT EXISTS "selectionsSubmittedAt" TIMESTAMP(3);
ALTER TABLE "StudioGallery" ADD COLUMN IF NOT EXISTS "clientFeedback" TEXT;

CREATE INDEX IF NOT EXISTS "StudioGallery_clientId_idx" ON "StudioGallery"("clientId");

DO $$ BEGIN
  ALTER TABLE "StudioGallery"
    ADD CONSTRAINT "StudioGallery_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- StudioGalleryMedia feedback
ALTER TABLE "StudioGalleryMedia" ADD COLUMN IF NOT EXISTS "feedback" TEXT;

-- StudioApproval extensions
ALTER TABLE "StudioApproval" ADD COLUMN IF NOT EXISTS "galleryRevision" INTEGER;
ALTER TABLE "StudioApproval" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "StudioApproval_idempotencyKey_key" ON "StudioApproval"("idempotencyKey");

-- Studio delivery status enum + tables
DO $$ BEGIN
  CREATE TYPE "StudioDeliveryStatus" AS ENUM ('DRAFT', 'READY', 'PUBLISHED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "StudioDeliveryPackage" (
  "id" TEXT NOT NULL,
  "studioProjectId" TEXT NOT NULL,
  "studioClientId" TEXT,
  "galleryId" TEXT,
  "galleryRevision" INTEGER,
  "title" TEXT NOT NULL,
  "status" "StudioDeliveryStatus" NOT NULL DEFAULT 'DRAFT',
  "accessToken" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudioDeliveryPackage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudioDeliveryPackage_accessToken_key" ON "StudioDeliveryPackage"("accessToken");
CREATE INDEX IF NOT EXISTS "StudioDeliveryPackage_studioProjectId_idx" ON "StudioDeliveryPackage"("studioProjectId");
CREATE INDEX IF NOT EXISTS "StudioDeliveryPackage_studioClientId_idx" ON "StudioDeliveryPackage"("studioClientId");
CREATE INDEX IF NOT EXISTS "StudioDeliveryPackage_galleryId_idx" ON "StudioDeliveryPackage"("galleryId");
CREATE INDEX IF NOT EXISTS "StudioDeliveryPackage_status_idx" ON "StudioDeliveryPackage"("status");

DO $$ BEGIN
  ALTER TABLE "StudioDeliveryPackage"
    ADD CONSTRAINT "StudioDeliveryPackage_studioProjectId_fkey"
    FOREIGN KEY ("studioProjectId") REFERENCES "StudioProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "StudioDeliveryPackage"
    ADD CONSTRAINT "StudioDeliveryPackage_studioClientId_fkey"
    FOREIGN KEY ("studioClientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "StudioDeliveryPackage"
    ADD CONSTRAINT "StudioDeliveryPackage_galleryId_fkey"
    FOREIGN KEY ("galleryId") REFERENCES "StudioGallery"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "StudioDeliveryPackageItem" (
  "id" TEXT NOT NULL,
  "studioDeliveryPackageId" TEXT NOT NULL,
  "studioMediaId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudioDeliveryPackageItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudioDeliveryPackageItem_studioDeliveryPackageId_studioMediaId_key"
  ON "StudioDeliveryPackageItem"("studioDeliveryPackageId", "studioMediaId");
CREATE INDEX IF NOT EXISTS "StudioDeliveryPackageItem_studioMediaId_idx"
  ON "StudioDeliveryPackageItem"("studioMediaId");

DO $$ BEGIN
  ALTER TABLE "StudioDeliveryPackageItem"
    ADD CONSTRAINT "StudioDeliveryPackageItem_studioDeliveryPackageId_fkey"
    FOREIGN KEY ("studioDeliveryPackageId") REFERENCES "StudioDeliveryPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "StudioDeliveryPackageItem"
    ADD CONSTRAINT "StudioDeliveryPackageItem_studioMediaId_fkey"
    FOREIGN KEY ("studioMediaId") REFERENCES "StudioMedia"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
