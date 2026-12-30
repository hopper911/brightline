import { createHmac, randomBytes } from "node:crypto";
import { timingSafeEqual } from "@/lib/crypto-buffer";

export const WEBHOOK_SIG_HEADER = "x-studio-os-signature";
export const WEBHOOK_TS_HEADER = "x-studio-os-timestamp";
export const WEBHOOK_EVENT_HEADER = "x-studio-os-event-id";

const MAX_SKEW_MS = 5 * 60 * 1000;

export function signWebhookPayload(input: {
  body: string;
  timestampMs: number;
  secret: string;
  eventId: string;
}) {
  const base = `${input.timestampMs}.${input.eventId}.${input.body}`;
  return createHmac("sha256", input.secret).update(base).digest("hex");
}

export function verifyWebhookSignature(input: {
  body: string;
  timestampHeader: string | null | undefined;
  signatureHeader: string | null | undefined;
  eventIdHeader: string | null | undefined;
  secret: string;
  nowMs?: number;
  /** Process-local fallback — prefer durable StudioWebhookReplay after verify */
  seenEventIds?: Set<string>;
}): { ok: true; eventId: string } | { ok: false; reason: string } {
  const tsRaw = input.timestampHeader?.trim();
  const sig = input.signatureHeader?.trim();
  const eventId = input.eventIdHeader?.trim();
  if (!tsRaw || !sig || !eventId) return { ok: false, reason: "missing_headers" };

  const ts = Number(tsRaw);
  if (!Number.isFinite(ts)) return { ok: false, reason: "invalid_timestamp" };

  const now = input.nowMs ?? Date.now();
  if (Math.abs(now - ts) > MAX_SKEW_MS) return { ok: false, reason: "expired_timestamp" };

  if (input.seenEventIds?.has(eventId)) return { ok: false, reason: "replay" };

  const expected = signWebhookPayload({
    body: input.body,
    timestampMs: ts,
    secret: input.secret,
    eventId,
  });

  try {
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, reason: "invalid_signature" };
    }
  } catch {
    return { ok: false, reason: "invalid_signature" };
  }

  input.seenEventIds?.add(eventId);
  return { ok: true, eventId };
}

export function newWebhookNonce() {
  return randomBytes(12).toString("hex");
}

export function isAllowedWebhookUrl(urlStr: string, allowedHosts: string[]) {
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  // Block obvious cloud metadata / link-local
  if (host === "169.254.169.254" || host.endsWith(".internal")) return false;
  return allowedHosts.includes(host);
}
