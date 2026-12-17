-- Studio OS Day 5 pre-implementation hardening — ADDITIVE ONLY
-- Adds StudioLead.idempotencyKey (nullable UNIQUE) for concurrency-safe inquiry dedupe.
-- Preserves inquirySource as non-unique business attribution.
-- DO NOT apply to production without gated migrate + human review.
-- Apply only on a verified isolated Neon branch (not branch name "production").

-- Compatibility: if any legacy rows stored keys as inquirySource = 'idem:…',
-- copy distinct keys into the new column before enforcing uniqueness.
ALTER TABLE "StudioLead" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

UPDATE "StudioLead"
SET "idempotencyKey" = substring("inquirySource" from 6)
WHERE "idempotencyKey" IS NULL
  AND "inquirySource" IS NOT NULL
  AND "inquirySource" LIKE 'idem:%'
  AND "inquirySource" NOT IN (
    SELECT s."inquirySource"
    FROM "StudioLead" s
    WHERE s."inquirySource" LIKE 'idem:%'
    GROUP BY s."inquirySource"
    HAVING COUNT(*) > 1
  );

-- Clear ambiguous duplicate idem: sources from the new column so UNIQUE can apply;
-- operators can reconcile those rows manually (duplicate prevention was best-effort before).
UPDATE "StudioLead"
SET "idempotencyKey" = NULL
WHERE "inquirySource" IN (
  SELECT s."inquirySource"
  FROM "StudioLead" s
  WHERE s."inquirySource" LIKE 'idem:%'
  GROUP BY s."inquirySource"
  HAVING COUNT(*) > 1
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudioLead_idempotencyKey_key"
  ON "StudioLead"("idempotencyKey");

CREATE INDEX IF NOT EXISTS "StudioLead_inquirySource_idx"
  ON "StudioLead"("inquirySource");
