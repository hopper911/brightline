-- Studio OS Day 3 foundation — ADDITIVE ONLY
-- Generated manually (Prisma CLI blocked by local filesystem deadlock on Day 3).
-- DO NOT apply to production without gated prod-migrate workflow + human review.
-- Apply status Day 3: NOT EXECUTED (policy: generate-and-review only).

-- Enums
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED', 'DEAD');
CREATE TYPE "MediaDerivativeKind" AS ENUM ('THUMB', 'WEB_FULL', 'ARCHIVE', 'PRINT', 'SOCIAL');
CREATE TYPE "ApprovalKind" AS ENUM ('GALLERY_SELECTION', 'PACKAGE_FEEDBACK', 'DOCUMENT_SIGNATURE');
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED');

-- DomainOutbox
CREATE TABLE "DomainOutbox" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "aggregateType" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "correlationId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "DomainOutbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DomainOutbox_status_nextAttemptAt_idx" ON "DomainOutbox"("status", "nextAttemptAt");
CREATE INDEX "DomainOutbox_aggregateType_aggregateId_idx" ON "DomainOutbox"("aggregateType", "aggregateId");
CREATE INDEX "DomainOutbox_correlationId_idx" ON "DomainOutbox"("correlationId");

-- StudioMediaDerivative
CREATE TABLE "StudioMediaDerivative" (
    "id" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "kind" "MediaDerivativeKind" NOT NULL,
    "r2Key" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "bytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudioMediaDerivative_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StudioMediaDerivative_mediaId_kind_key" ON "StudioMediaDerivative"("mediaId", "kind");
CREATE INDEX "StudioMediaDerivative_r2Key_idx" ON "StudioMediaDerivative"("r2Key");

ALTER TABLE "StudioMediaDerivative"
  ADD CONSTRAINT "StudioMediaDerivative_mediaId_fkey"
  FOREIGN KEY ("mediaId") REFERENCES "StudioMedia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- StudioApproval
CREATE TABLE "StudioApproval" (
    "id" TEXT NOT NULL,
    "kind" "ApprovalKind" NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "projectId" TEXT,
    "galleryId" TEXT,
    "packageId" TEXT,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "StudioApproval_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StudioApproval_projectId_status_idx" ON "StudioApproval"("projectId", "status");
CREATE INDEX "StudioApproval_galleryId_idx" ON "StudioApproval"("galleryId");
CREATE INDEX "StudioApproval_packageId_idx" ON "StudioApproval"("packageId");

ALTER TABLE "StudioApproval"
  ADD CONSTRAINT "StudioApproval_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "StudioProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
