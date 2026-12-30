-- Studio OS Day 8 — AI execution + human review (ADDITIVE)
-- Apply only on verified isolated development database (studio-os-dev).
-- DO NOT apply to production without gated review.

DO $$ BEGIN
  CREATE TYPE "StudioAiTaskType" AS ENUM ('INQUIRY_ANALYSIS', 'QUALIFICATION_ASSIST', 'PROJECT_BRIEF');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "StudioAiExecutionStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "StudioAiReviewStatus" AS ENUM ('PENDING_REVIEW', 'ACCEPTED', 'EDITED', 'REJECTED', 'SUPERSEDED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "StudioAiExecution" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "projectId" TEXT,
  "taskType" "StudioAiTaskType" NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT,
  "promptId" TEXT NOT NULL,
  "promptVersion" INTEGER NOT NULL,
  "schemaVersion" INTEGER NOT NULL DEFAULT 1,
  "inputFingerprint" TEXT NOT NULL,
  "status" "StudioAiExecutionStatus" NOT NULL DEFAULT 'PENDING',
  "reviewStatus" "StudioAiReviewStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "resultJson" JSONB,
  "editedJson" JSONB,
  "acceptedFields" JSONB,
  "actorId" TEXT,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "correlationId" TEXT,
  "promptTokens" INTEGER,
  "completionTokens" INTEGER,
  "latencyMs" INTEGER,
  "costEstimateUsd" DECIMAL(12,6),
  "errorCategory" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "StudioAiExecution_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StudioAiExecution_leadId_createdAt_idx" ON "StudioAiExecution"("leadId", "createdAt");
CREATE INDEX IF NOT EXISTS "StudioAiExecution_status_idx" ON "StudioAiExecution"("status");
CREATE INDEX IF NOT EXISTS "StudioAiExecution_reviewStatus_idx" ON "StudioAiExecution"("reviewStatus");
CREATE INDEX IF NOT EXISTS "StudioAiExecution_inputFingerprint_idx" ON "StudioAiExecution"("inputFingerprint");
CREATE INDEX IF NOT EXISTS "StudioAiExecution_taskType_createdAt_idx" ON "StudioAiExecution"("taskType", "createdAt");

DO $$ BEGIN
  ALTER TABLE "StudioAiExecution"
    ADD CONSTRAINT "StudioAiExecution_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "StudioLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
