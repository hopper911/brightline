/**
 * Day 11 DB integration — durable webhook replay + delivery idempotency.
 * studio-os-dev only (ep-snowy-smoke-awnivpd8).
 */
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  claimIntegrationDelivery,
  recordWebhookEventOnce,
} from "./adapters/durable-delivery";
import {
  signWebhookPayload,
  verifyWebhookSignature,
} from "./adapters/webhook-security";

function hostOf(url: string | undefined) {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

const dbHost = hostOf(process.env.DATABASE_URL);
const marker = process.env.STUDIO_OS_DEV_ENDPOINT_ID?.trim() || "";
const isDevTarget =
  Boolean(marker) &&
  dbHost.includes(marker) &&
  !dbHost.includes("ep-icy-field-ahhobt3q");

describe.runIf(isDevTarget)("Day 11 reliability (studio-os-dev)", () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("enforces durable webhook replay uniqueness across claims", async () => {
    const eventId = `day11-replay-${stamp}`;
    const scope = "studio-os-day11";

    const first = await recordWebhookEventOnce(prisma, { scope, eventId });
    const second = await recordWebhookEventOnce(prisma, { scope, eventId });
    expect(first.accepted).toBe(true);
    expect(second.accepted).toBe(false);

    const count = await prisma.studioWebhookReplay.count({
      where: { scope, eventId },
    });
    expect(count).toBe(1);
  });

  it("enforces durable integration delivery uniqueness", async () => {
    const key = `email:day11-db-${stamp}`;
    const a = await claimIntegrationDelivery(prisma, {
      channel: "email",
      idempotencyKey: key,
      resultMeta: { synthetic: true },
    });
    const b = await claimIntegrationDelivery(prisma, {
      channel: "email",
      idempotencyKey: key,
    });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.id).toBe(a.id);
  });

  it("rejects invalid webhook signatures before durable record", async () => {
    const secret = "day11-integration-secret";
    const body = JSON.stringify({ synthetic: true, stamp });
    const ts = Date.now();
    const eventId = `day11-sig-${stamp}`;
    const verified = verifyWebhookSignature({
      body,
      timestampHeader: String(ts),
      signatureHeader: "not-a-valid-signature",
      eventIdHeader: eventId,
      secret,
    });
    expect(verified.ok).toBe(false);

    // Only record after successful verify (contract)
    if (verified.ok) {
      await recordWebhookEventOnce(prisma, { scope: "n8n", eventId });
    }
    const count = await prisma.studioWebhookReplay.count({
      where: { scope: "n8n", eventId },
    });
    expect(count).toBe(0);

    const sig = signWebhookPayload({
      body,
      timestampMs: ts,
      secret,
      eventId,
    });
    const ok = verifyWebhookSignature({
      body,
      timestampHeader: String(ts),
      signatureHeader: sig,
      eventIdHeader: eventId,
      secret,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      const recorded = await recordWebhookEventOnce(prisma, {
        scope: "n8n",
        eventId: ok.eventId,
      });
      expect(recorded.accepted).toBe(true);
    }
  });

  it("survives concurrent delivery claims (at most one created)", async () => {
    const key = `hook:day11-race-${stamp}`;
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        claimIntegrationDelivery(prisma, {
          channel: "webhook",
          idempotencyKey: key,
        })
      )
    );
    const created = results.filter((r) => r.created);
    expect(created.length).toBe(1);
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
  });
});

describe.runIf(!isDevTarget)("Day 11 reliability guards", () => {
  it.skip("skipped — DATABASE_URL is not the verified studio-os-dev endpoint", () => {});
});
