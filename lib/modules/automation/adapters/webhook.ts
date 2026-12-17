import { loadAutomationConfig } from "../config";
import {
  isAllowedWebhookUrl,
  signWebhookPayload,
  WEBHOOK_EVENT_HEADER,
  WEBHOOK_SIG_HEADER,
  WEBHOOK_TS_HEADER,
} from "./webhook-security";
import { claimIntegrationDelivery, type DeliveryDb } from "./durable-delivery";

export type WebhookDeliveryInput = {
  eventId: string;
  eventType: string;
  body: Record<string, unknown>;
  destination?: "local" | "n8n";
  idempotencyKey: string;
  db?: DeliveryDb;
};

export type WebhookDeliveryResult = {
  mode: "disabled" | "mock" | "live";
  delivered: boolean;
  statusCode: number | null;
  meta: Record<string, unknown>;
};

const deliveredKeys = new Set<string>();

export async function deliverSignedWebhook(
  input: WebhookDeliveryInput
): Promise<WebhookDeliveryResult> {
  const cfg = loadAutomationConfig();
  const mode = input.destination === "n8n" ? cfg.n8nMode : cfg.webhookMode;
  const url = input.destination === "n8n" ? cfg.n8nWebhookUrl : cfg.webhookUrl;

  if (mode === "disabled") {
    return { mode: "disabled", delivered: false, statusCode: null, meta: { reason: "webhook_disabled" } };
  }

  const channel = input.destination === "n8n" ? "n8n" : "webhook";

  if (input.db) {
    const claim = await claimIntegrationDelivery(input.db, {
      channel,
      idempotencyKey: input.idempotencyKey,
      resultMeta: { eventType: input.eventType },
    });
    if (!claim.created) {
      return {
        mode: mode === "live" ? "live" : "mock",
        delivered: true,
        statusCode: 200,
        meta: { duplicate: true, durable: true },
      };
    }
  } else if (deliveredKeys.has(input.idempotencyKey)) {
    return {
      mode: mode === "live" ? "live" : "mock",
      delivered: true,
      statusCode: 200,
      meta: { duplicate: true, durable: false },
    };
  }

  const payload = {
    schemaVersion: 1,
    eventId: input.eventId,
    eventType: input.eventType,
    idempotencyKey: input.idempotencyKey,
    data: input.body,
  };
  const body = JSON.stringify(payload);

  if (mode === "mock" || !url) {
    if (!input.db) deliveredKeys.add(input.idempotencyKey);
    return {
      mode: "mock",
      delivered: true,
      statusCode: 200,
      meta: { simulated: true, bytes: body.length, durable: Boolean(input.db) },
    };
  }

  if (!cfg.webhookSecret) {
    return { mode: "live", delivered: false, statusCode: null, meta: { reason: "missing_secret" } };
  }
  if (!isAllowedWebhookUrl(url, cfg.allowedWebhookHosts)) {
    return { mode: "live", delivered: false, statusCode: null, meta: { reason: "destination_forbidden" } };
  }

  const ts = Date.now();
  const sig = signWebhookPayload({
    body,
    timestampMs: ts,
    secret: cfg.webhookSecret,
    eventId: input.eventId,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [WEBHOOK_TS_HEADER]: String(ts),
        [WEBHOOK_SIG_HEADER]: sig,
        [WEBHOOK_EVENT_HEADER]: input.eventId,
      },
      body,
      signal: controller.signal,
    });
    if (!input.db) deliveredKeys.add(input.idempotencyKey);
    return {
      mode: "live",
      delivered: res.ok,
      statusCode: res.status,
      meta: { ok: res.ok, durable: Boolean(input.db) },
    };
  } catch (err) {
    return {
      mode: "live",
      delivered: false,
      statusCode: null,
      meta: {
        reason: "network_error",
        category: err instanceof Error && err.name === "AbortError" ? "timeout" : "transient",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export function clearMockWebhookDedupe() {
  deliveredKeys.clear();
}
