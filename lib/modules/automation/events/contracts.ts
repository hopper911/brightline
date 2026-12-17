import { z } from "zod";

export const BUSINESS_EVENT_TYPES = [
  "lead.created",
  "lead.qualified",
  "lead.converted",
  "lead.follow_up_due",
  "asset.ready",
  "gallery.approved",
  "invoice.issued",
  "ai.analysis_completed",
] as const;

export type BusinessEventType = (typeof BUSINESS_EVENT_TYPES)[number];

export const BusinessEventEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  eventType: z.enum(BUSINESS_EVENT_TYPES),
  entityType: z.string().min(1).max(64),
  entityId: z.string().min(1).max(128),
  occurredAt: z.string().datetime(),
  correlationId: z.string().min(1).max(128),
  causationId: z.string().max(128).nullable().optional(),
  idempotencyKey: z.string().min(1).max(200),
  producingModule: z.string().min(1).max(64),
  payload: z.record(z.unknown()).default({}),
});

export type BusinessEventEnvelope = z.infer<typeof BusinessEventEnvelopeSchema>;

export function parseBusinessEventEnvelope(raw: unknown): BusinessEventEnvelope {
  return BusinessEventEnvelopeSchema.parse(raw);
}

export function buildBusinessEvent(input: {
  eventType: BusinessEventType;
  entityType: string;
  entityId: string;
  correlationId?: string;
  causationId?: string | null;
  idempotencyKey: string;
  producingModule: string;
  payload?: Record<string, unknown>;
  occurredAt?: Date;
}): BusinessEventEnvelope {
  return parseBusinessEventEnvelope({
    schemaVersion: 1,
    eventType: input.eventType,
    entityType: input.entityType,
    entityId: input.entityId,
    occurredAt: (input.occurredAt ?? new Date()).toISOString(),
    correlationId: input.correlationId ?? input.idempotencyKey,
    causationId: input.causationId ?? null,
    idempotencyKey: input.idempotencyKey,
    producingModule: input.producingModule,
    payload: input.payload ?? {},
  });
}
