/**
 * Day 11 unit tests — durable delivery contracts, finance completeness, authz matrix.
 */
import { describe, expect, it, vi } from "vitest";
import {
  claimIntegrationDelivery,
  recordWebhookEventOnce,
} from "./adapters/durable-delivery";
import {
  verifyWebhookSignature,
  signWebhookPayload,
} from "./adapters/webhook-security";
import { computeFinanceAnalytics } from "@/lib/modules/analytics/finance-metrics";
import {
  canPerformAction,
  assertClientIsolation,
  type AuthzActor,
} from "@/lib/shared/authz/roles";
import { AppError } from "@/lib/shared/errors/app-error";
import { Prisma } from "@prisma/client";
import { resolveDateRange } from "@/lib/modules/analytics/date-ranges";

describe("Day 11 durable delivery claims", () => {
  it("claims once then reports duplicate", async () => {
    const store = new Map<string, { id: string; idempotencyKey: string }>();
    const db = {
      studioIntegrationDelivery: {
        create: vi.fn(async ({ data }: { data: { idempotencyKey: string } }) => {
          if (store.has(data.idempotencyKey)) {
            const err = new Error("Unique constraint") as Error & { code?: string };
            err.code = "P2002";
            throw err;
          }
          const row = { id: `del_${store.size + 1}`, idempotencyKey: data.idempotencyKey };
          store.set(data.idempotencyKey, row);
          return row;
        }),
        findUnique: vi.fn(async ({ where }: { where: { idempotencyKey: string } }) => {
          return store.get(where.idempotencyKey) ?? null;
        }),
      },
      studioWebhookReplay: {
        create: vi.fn(),
        findUnique: vi.fn(),
      },
    };

    const a = await claimIntegrationDelivery(db as never, {
      channel: "email",
      idempotencyKey: "email:day11:1",
    });
    const b = await claimIntegrationDelivery(db as never, {
      channel: "email",
      idempotencyKey: "email:day11:1",
    });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.id).toBe(a.id);
  });

  it("records webhook event once then rejects replay", async () => {
    const store = new Map<string, true>();
    const db = {
      studioIntegrationDelivery: {
        create: vi.fn(),
        findUnique: vi.fn(),
      },
      studioWebhookReplay: {
        create: vi.fn(async ({ data }: { data: { scope: string; eventId: string } }) => {
          const key = `${data.scope}:${data.eventId}`;
          if (store.has(key)) {
            const err = new Error("Unique") as Error & { code?: string };
            err.code = "P2002";
            throw err;
          }
          store.set(key, true);
          return { id: "wr_1" };
        }),
        findUnique: vi.fn(
          async ({
            where,
          }: {
            where: { scope_eventId: { scope: string; eventId: string } };
          }) => {
            const key = `${where.scope_eventId.scope}:${where.scope_eventId.eventId}`;
            return store.has(key) ? { id: "wr_1" } : null;
          }
        ),
      },
    };

    const first = await recordWebhookEventOnce(db as never, {
      scope: "n8n",
      eventId: "evt_day11_1",
    });
    const second = await recordWebhookEventOnce(db as never, {
      scope: "n8n",
      eventId: "evt_day11_1",
    });
    expect(first.accepted).toBe(true);
    expect(second.accepted).toBe(false);
  });

  it("verifies signature before any replay bookkeeping should occur", () => {
    const secret = "day11-test-secret";
    const body = JSON.stringify({ ok: true });
    const ts = Date.now();
    const eventId = "evt-pre-verify";
    const sig = signWebhookPayload({ body, timestampMs: ts, secret, eventId });
    const bad = verifyWebhookSignature({
      body,
      timestampHeader: String(ts),
      signatureHeader: "deadbeef",
      eventIdHeader: eventId,
      secret,
    });
    expect(bad.ok).toBe(false);
    const good = verifyWebhookSignature({
      body,
      timestampHeader: String(ts),
      signatureHeader: sig,
      eventIdHeader: eventId,
      secret,
    });
    expect(good.ok).toBe(true);
    if (good.ok) expect(good.eventId).toBe(eventId);
  });
});

describe("Day 11 finance completeness", () => {
  it("flags truncated scans explicitly", async () => {
    const invoices = Array.from({ length: 5 }, (_, i) => ({
      id: `inv_${i}`,
      status: "SENT" as const,
      total: new Prisma.Decimal("100.00"),
      amountPaid: new Prisma.Decimal("0"),
      notes: i === 0 ? "TEST — NOT PAYABLE" : "business",
      paymentInstructions: i === 0 ? "TEST — NOT PAYABLE" : null,
      issuedAt: new Date("2026-12-01T00:00:00.000Z"),
      sentAt: null,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
    }));

    const db = {
      studioInvoice: {
        count: vi.fn(async () => 12),
        findMany: vi.fn(async () => invoices),
      },
      studioProject: {
        aggregate: vi.fn(async () => ({ _sum: { totalPrice: new Prisma.Decimal("0") } })),
      },
    };

    const range = resolveDateRange({ preset: "last_30_days" }, new Date("2026-12-16T12:00:00Z"));
    const result = await computeFinanceAnalytics(db as never, range, { scanLimit: 5 });
    expect(result.completeness.truncated).toBe(true);
    expect(result.completeness.scannedRows).toBe(5);
    expect(result.notes[0]).toMatch(/INCOMPLETE/i);
    expect(result.issuedTestTotal).toBe("100.00");
    expect(result.issuedNonTestTotal).toBe("400.00");
  });
});

describe("Day 11 authorization matrix", () => {
  const admin: AuthzActor = { role: "administrator" };
  const clientA: AuthzActor = {
    role: "client",
    galleryId: "gal_a",
    packageId: "pkg_a",
    invoiceId: "inv_a",
    clientId: "cli_a",
  };
  const clientB: AuthzActor = {
    role: "client",
    galleryId: "gal_b",
    packageId: "pkg_b",
    invoiceId: "inv_b",
    clientId: "cli_b",
  };

  it("rejects cross-client gallery/delivery/invoice reads", () => {
    expect(
      canPerformAction(clientB, "read", { type: "gallery", galleryId: "gal_a" })
    ).toBe(false);
    expect(
      canPerformAction(clientB, "read", { type: "package", id: "pkg_a" })
    ).toBe(false);
    expect(
      canPerformAction(clientB, "read", { type: "invoice", id: "inv_a" })
    ).toBe(false);
    expect(() =>
      assertClientIsolation(clientB, { type: "gallery", galleryId: "gal_a" })
    ).toThrow(AppError);
  });

  it("allows owning client approve and staff export/retry", () => {
    expect(
      canPerformAction(clientA, "approve", { type: "approval", galleryId: "gal_a" })
    ).toBe(true);
    expect(canPerformAction(admin, "export", { type: "analytics" })).toBe(true);
    expect(canPerformAction(admin, "retry", { type: "automation_run" })).toBe(true);
    expect(canPerformAction(clientA, "export", { type: "csv_export" })).toBe(false);
    expect(canPerformAction({ role: "visitor" }, "read", { type: "lead" })).toBe(false);
  });
});
