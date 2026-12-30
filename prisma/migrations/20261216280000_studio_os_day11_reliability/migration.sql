-- Studio OS Day 11 — durable webhook replay + integration delivery idempotency (ADDITIVE)
-- Apply only on verified isolated development database (studio-os-dev).

CREATE TABLE IF NOT EXISTS "StudioWebhookReplay" (
  "id" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "meta" JSONB,
  CONSTRAINT "StudioWebhookReplay_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudioWebhookReplay_scope_eventId_key"
  ON "StudioWebhookReplay"("scope", "eventId");
CREATE INDEX IF NOT EXISTS "StudioWebhookReplay_receivedAt_idx"
  ON "StudioWebhookReplay"("receivedAt");

CREATE TABLE IF NOT EXISTS "StudioIntegrationDelivery" (
  "id" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DELIVERED',
  "resultMeta" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudioIntegrationDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudioIntegrationDelivery_idempotencyKey_key"
  ON "StudioIntegrationDelivery"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "StudioIntegrationDelivery_channel_createdAt_idx"
  ON "StudioIntegrationDelivery"("channel", "createdAt");
