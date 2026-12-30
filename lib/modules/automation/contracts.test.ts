import { describe, expect, it } from "vitest";
import {
  buildBusinessEvent,
  parseBusinessEventEnvelope,
  BUSINESS_EVENT_TYPES,
} from "./events/contracts";
import {
  signWebhookPayload,
  verifyWebhookSignature,
  isAllowedWebhookUrl,
} from "./adapters/webhook-security";
import { sendAutomationEmail, clearMockEmailDedupe } from "./adapters/email";
import { deliverSignedWebhook, clearMockWebhookDedupe } from "./adapters/webhook";
import { workflowsForEvent, AUTOMATION_REGISTRY } from "./registry";

describe("Day 9 business event contracts", () => {
  it("accepts a valid lead.created envelope", () => {
    const env = buildBusinessEvent({
      eventType: "lead.created",
      entityType: "StudioLead",
      entityId: "lead_1",
      idempotencyKey: "lead.created:lead_1",
      producingModule: "crm",
      payload: { source: "website_contact" },
    });
    expect(env.schemaVersion).toBe(1);
    expect(env.eventType).toBe("lead.created");
    expect(parseBusinessEventEnvelope(env).entityId).toBe("lead_1");
  });

  it("rejects unsupported event types", () => {
    expect(() =>
      parseBusinessEventEnvelope({
        schemaVersion: 1,
        eventType: "lead.exploded",
        entityType: "StudioLead",
        entityId: "x",
        occurredAt: new Date().toISOString(),
        correlationId: "c",
        idempotencyKey: "k",
        producingModule: "crm",
        payload: {},
      })
    ).toThrow();
  });

  it("rejects invalid schema version", () => {
    expect(() =>
      parseBusinessEventEnvelope({
        schemaVersion: 99,
        eventType: "lead.created",
        entityType: "StudioLead",
        entityId: "x",
        occurredAt: new Date().toISOString(),
        correlationId: "c",
        idempotencyKey: "k",
        producingModule: "crm",
        payload: {},
      })
    ).toThrow();
  });

  it("lists core event types used by Day 9 workflows", () => {
    expect(BUSINESS_EVENT_TYPES).toContain("lead.created");
    expect(BUSINESS_EVENT_TYPES).toContain("lead.follow_up_due");
    expect(BUSINESS_EVENT_TYPES).toContain("gallery.approved");
  });
});

describe("Day 9 automation registry", () => {
  it("routes lead.created to new_lead_notify", () => {
    const wfs = workflowsForEvent("lead.created");
    expect(wfs.map((w) => w.id)).toContain("new_lead_notify");
  });

  it("registers at least three workflows", () => {
    expect(AUTOMATION_REGISTRY.length).toBeGreaterThanOrEqual(3);
  });
});

describe("Day 9 webhook security", () => {
  const secret = "test-webhook-secret-day09";
  const body = JSON.stringify({ hello: "world" });
  const eventId = "evt_1";

  it("accepts a valid signature", () => {
    const ts = Date.now();
    const sig = signWebhookPayload({ body, timestampMs: ts, secret, eventId });
    const seen = new Set<string>();
    const result = verifyWebhookSignature({
      body,
      timestampHeader: String(ts),
      signatureHeader: sig,
      eventIdHeader: eventId,
      secret,
      seenEventIds: seen,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.eventId).toBe(eventId);
  });

  it("rejects modified payloads", () => {
    const ts = Date.now();
    const sig = signWebhookPayload({ body, timestampMs: ts, secret, eventId });
    const result = verifyWebhookSignature({
      body: JSON.stringify({ hello: "tampered" }),
      timestampHeader: String(ts),
      signatureHeader: sig,
      eventIdHeader: eventId,
      secret,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_signature");
  });

  it("rejects expired timestamps", () => {
    const ts = Date.now() - 10 * 60 * 1000;
    const sig = signWebhookPayload({ body, timestampMs: ts, secret, eventId });
    const result = verifyWebhookSignature({
      body,
      timestampHeader: String(ts),
      signatureHeader: sig,
      eventIdHeader: eventId,
      secret,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("expired_timestamp");
  });

  it("rejects replayed event ids", () => {
    const ts = Date.now();
    const sig = signWebhookPayload({ body, timestampMs: ts, secret, eventId });
    const seen = new Set<string>([eventId]);
    const result = verifyWebhookSignature({
      body,
      timestampHeader: String(ts),
      signatureHeader: sig,
      eventIdHeader: eventId,
      secret,
      seenEventIds: seen,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("replay");
  });

  it("rejects missing headers", () => {
    const result = verifyWebhookSignature({
      body,
      timestampHeader: null,
      signatureHeader: null,
      eventIdHeader: null,
      secret,
    });
    expect(result.ok).toBe(false);
  });

  it("blocks non-allowlisted webhook hosts", () => {
    expect(isAllowedWebhookUrl("https://evil.example/hook", ["localhost"])).toBe(false);
    expect(isAllowedWebhookUrl("http://127.0.0.1:3000/hook", ["127.0.0.1"])).toBe(true);
    expect(isAllowedWebhookUrl("http://169.254.169.254/latest", ["169.254.169.254"])).toBe(
      false
    );
  });
});

describe("Day 9 mock adapters", () => {
  it("mock email dedupes by idempotency key", async () => {
    clearMockEmailDedupe();
    process.env.STUDIO_OS_AUTOMATION_ENABLED = "1";
    process.env.STUDIO_OS_AUTOMATION_EMAIL_MODE = "mock";
    const a = await sendAutomationEmail({
      templateId: "new-inquiry",
      toSynthetic: "ops+synthetic@brightline.local",
      subject: "t",
      bodyPreview: "b",
      idempotencyKey: "email:test:1",
    });
    const b = await sendAutomationEmail({
      templateId: "new-inquiry",
      toSynthetic: "ops+synthetic@brightline.local",
      subject: "t",
      bodyPreview: "b",
      idempotencyKey: "email:test:1",
    });
    expect(a.delivered).toBe(true);
    expect(b.meta.duplicate).toBe(true);
  });

  it("mock webhook dedupes delivery", async () => {
    clearMockWebhookDedupe();
    process.env.STUDIO_OS_AUTOMATION_ENABLED = "1";
    process.env.STUDIO_OS_AUTOMATION_WEBHOOK_MODE = "mock";
    process.env.STUDIO_OS_AUTOMATION_N8N_MODE = "mock";
    const a = await deliverSignedWebhook({
      eventId: "e1",
      eventType: "lead.created",
      body: { leadId: "l1" },
      destination: "n8n",
      idempotencyKey: "hook:test:1",
    });
    const b = await deliverSignedWebhook({
      eventId: "e1",
      eventType: "lead.created",
      body: { leadId: "l1" },
      destination: "n8n",
      idempotencyKey: "hook:test:1",
    });
    expect(a.mode).toBe("mock");
    expect(b.meta.duplicate).toBe(true);
  });
});
