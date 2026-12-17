import { loadAutomationConfig } from "../config";
import { claimIntegrationDelivery, type DeliveryDb } from "./durable-delivery";

export type EmailSendInput = {
  templateId: string;
  toSynthetic: string;
  subject: string;
  bodyPreview: string;
  correlationId?: string;
  idempotencyKey: string;
  /** When provided, uses durable DB idempotency instead of process memory */
  db?: DeliveryDb;
};

export type EmailSendResult = {
  mode: "disabled" | "mock" | "live";
  delivered: boolean;
  messageId: string | null;
  meta: Record<string, unknown>;
};

/** Fallback for unit tests without DB — process-local only. */
const sentKeys = new Set<string>();

/** Development-safe email adapter — never sends to real customers in Day 11. */
export async function sendAutomationEmail(input: EmailSendInput): Promise<EmailSendResult> {
  const cfg = loadAutomationConfig();
  if (cfg.emailMode === "disabled") {
    return {
      mode: "disabled",
      delivered: false,
      messageId: null,
      meta: { reason: "email_disabled" },
    };
  }

  if (cfg.emailMode === "live") {
    return {
      mode: "live",
      delivered: false,
      messageId: null,
      meta: { reason: "live_email_blocked_day11" },
    };
  }

  if (input.db) {
    const claim = await claimIntegrationDelivery(input.db, {
      channel: "email",
      idempotencyKey: input.idempotencyKey,
      resultMeta: { templateId: input.templateId },
    });
    if (!claim.created) {
      return {
        mode: "mock",
        delivered: true,
        messageId: `mock-dup-${input.idempotencyKey.slice(0, 12)}`,
        meta: { duplicate: true, durable: true, templateId: input.templateId },
      };
    }
    return {
      mode: "mock",
      delivered: true,
      messageId: `mock-${input.idempotencyKey.slice(0, 16)}`,
      meta: {
        templateId: input.templateId,
        to: input.toSynthetic,
        subject: input.subject,
        preview: input.bodyPreview.slice(0, 200),
        durable: true,
      },
    };
  }

  if (sentKeys.has(input.idempotencyKey)) {
    return {
      mode: "mock",
      delivered: true,
      messageId: `mock-dup-${input.idempotencyKey.slice(0, 12)}`,
      meta: { duplicate: true, templateId: input.templateId, durable: false },
    };
  }
  sentKeys.add(input.idempotencyKey);

  return {
    mode: "mock",
    delivered: true,
    messageId: `mock-${input.idempotencyKey.slice(0, 16)}`,
    meta: {
      templateId: input.templateId,
      to: input.toSynthetic,
      subject: input.subject,
      preview: input.bodyPreview.slice(0, 200),
      durable: false,
    },
  };
}

/** Test helper */
export function clearMockEmailDedupe() {
  sentKeys.clear();
}
