-- Studio OS Day 9 — automation outbox extensions + StudioAutomationRun (ADDITIVE)
-- Apply only on verified isolated development database (studio-os-dev).

ALTER TABLE "DomainOutbox" ADD COLUMN IF NOT EXISTS "causationId" TEXT;
ALTER TABLE "DomainOutbox" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
ALTER TABLE "DomainOutbox" ADD COLUMN IF NOT EXISTS "leaseUntil" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "DomainOutbox_idempotencyKey_key" ON "DomainOutbox"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "DomainOutbox_eventType_createdAt_idx" ON "DomainOutbox"("eventType", "createdAt");

DO $$ BEGIN
  CREATE TYPE "StudioAutomationRunStatus" AS ENUM (
    'PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'RETRY_SCHEDULED', 'DEAD_LETTER', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "StudioAutomationRun" (
  "id" TEXT NOT NULL,
  "outboxEventId" TEXT NOT NULL,
  "workflowId" TEXT NOT NULL,
  "workflowVersion" INTEGER NOT NULL DEFAULT 1,
  "status" "StudioAutomationRunStatus" NOT NULL DEFAULT 'PENDING',
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "idempotencyKey" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "nextRetryAt" TIMESTAMP(3),
  "leaseUntil" TIMESTAMP(3),
  "lastErrorCategory" TEXT,
  "resultMeta" JSONB,
  "correlationId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudioAutomationRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudioAutomationRun_idempotencyKey_key" ON "StudioAutomationRun"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "StudioAutomationRun_status_nextRetryAt_idx" ON "StudioAutomationRun"("status", "nextRetryAt");
CREATE INDEX IF NOT EXISTS "StudioAutomationRun_workflowId_createdAt_idx" ON "StudioAutomationRun"("workflowId", "createdAt");
CREATE INDEX IF NOT EXISTS "StudioAutomationRun_outboxEventId_idx" ON "StudioAutomationRun"("outboxEventId");
CREATE INDEX IF NOT EXISTS "StudioAutomationRun_correlationId_idx" ON "StudioAutomationRun"("correlationId");

DO $$ BEGIN
  ALTER TABLE "StudioAutomationRun"
    ADD CONSTRAINT "StudioAutomationRun_outboxEventId_fkey"
    FOREIGN KEY ("outboxEventId") REFERENCES "DomainOutbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
