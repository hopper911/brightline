import type { BusinessEventType } from "./events/contracts";
import type { PrismaClient } from "@prisma/client";
import type { BusinessEventEnvelope } from "./events/contracts";
import { sendAutomationEmail } from "./adapters/email";
import { deliverSignedWebhook } from "./adapters/webhook";

export type AutomationHandlerContext = {
  db: Pick<
    PrismaClient,
    | "studioNotification"
    | "studioLead"
    | "studioGallery"
    | "studioIntegrationDelivery"
    | "studioWebhookReplay"
  >;
  eventId: string;
  envelope: BusinessEventEnvelope;
  runIdempotencyKey: string;
  /** Test hook: force transient failure once */
  forceTransientFailure?: boolean;
};

export type AutomationHandlerResult = {
  ok: boolean;
  retryable?: boolean;
  errorCategory?: string;
  meta?: Record<string, unknown>;
};

export type AutomationWorkflow = {
  id: string;
  version: number;
  trigger: BusinessEventType;
  enabled: boolean;
  purpose: string;
  maxAttempts: number;
  timeoutMs: number;
  handler: (ctx: AutomationHandlerContext) => Promise<AutomationHandlerResult>;
};

async function notifyInternal(
  db: AutomationHandlerContext["db"],
  input: {
    kind: string;
    title: string;
    body: string;
    projectId?: string | null;
    payload: Record<string, unknown>;
    /** Stable effect key — durable via StudioIntegrationDelivery when available */
    effectKey: string;
  }
) {
  // Durable side-effect claim (survives restarts) — title is not the sole authority
  if ("studioIntegrationDelivery" in db && db.studioIntegrationDelivery) {
    const { claimIntegrationDelivery } = await import("./adapters/durable-delivery");
    const claim = await claimIntegrationDelivery(db as never, {
      channel: "notification",
      idempotencyKey: `notification:${input.effectKey}`,
      resultMeta: { title: input.title, kind: input.kind },
    });
    if (!claim.created) {
      return { created: false, id: claim.id, durable: true };
    }
  } else {
    const existing = await db.studioNotification.findFirst({
      where: { kind: input.kind, title: input.title },
      orderBy: { createdAt: "desc" },
    });
    if (existing) {
      const age = Date.now() - existing.createdAt.getTime();
      if (age < 24 * 60 * 60 * 1000) {
        return { created: false, id: existing.id, durable: false };
      }
    }
  }
  const row = await db.studioNotification.create({
    data: {
      kind: input.kind,
      title: input.title,
      body: input.body,
      studioProjectId: input.projectId ?? null,
      payload: { ...input.payload, effectKey: input.effectKey },
    },
  });
  return { created: true, id: row.id, durable: true };
}

export const AUTOMATION_REGISTRY: AutomationWorkflow[] = [
  {
    id: "new_lead_notify",
    version: 1,
    trigger: "lead.created",
    enabled: true,
    purpose: "Internal + mock email/webhook for new inquiry",
    maxAttempts: 5,
    timeoutMs: 10_000,
    async handler(ctx) {
      if (ctx.forceTransientFailure) {
        return { ok: false, retryable: true, errorCategory: "transient" };
      }
      const leadId = ctx.envelope.entityId;
      const note = await notifyInternal(ctx.db, {
        kind: "automation.notification",
        title: `new_inquiry:${leadId}`,
        body: "New customer inquiry requires operator review",
        effectKey: `new_inquiry:${leadId}`,
        payload: {
          eventType: "lead.created",
          leadId,
          href: `/admin/studio-leads/${leadId}`,
          correlationId: ctx.envelope.correlationId,
        },
      });
      const email = await sendAutomationEmail({
        templateId: "new-inquiry",
        toSynthetic: "ops+synthetic@brightline.local",
        subject: "New Studio OS inquiry",
        bodyPreview: `Lead ${leadId} created — review in admin.`,
        correlationId: ctx.envelope.correlationId,
        idempotencyKey: `email:new_lead:${leadId}`,
        db: ctx.db,
      });
      const hook = await deliverSignedWebhook({
        eventId: ctx.eventId,
        eventType: "lead.created",
        body: { leadId, href: `/admin/studio-leads/${leadId}` },
        destination: "n8n",
        idempotencyKey: `hook:new_lead:${leadId}`,
        db: ctx.db,
      });
      return {
        ok: true,
        meta: { notification: note, email, webhook: hook },
      };
    },
  },
  {
    id: "follow_up_reminder",
    version: 1,
    trigger: "lead.follow_up_due",
    enabled: true,
    purpose: "Remind operator of overdue lead follow-up",
    maxAttempts: 5,
    timeoutMs: 8_000,
    async handler(ctx) {
      const leadId = ctx.envelope.entityId;
      const occurrence =
        typeof ctx.envelope.payload.occurrenceKey === "string"
          ? ctx.envelope.payload.occurrenceKey
          : leadId;
      const note = await notifyInternal(ctx.db, {
        kind: "automation.notification",
        title: `follow_up:${occurrence}`,
        body: "Lead follow-up is due",
        effectKey: `follow_up:${occurrence}`,
        payload: {
          eventType: "lead.follow_up_due",
          leadId,
          href: `/admin/studio-leads/${leadId}`,
          occurrenceKey: occurrence,
        },
      });
      const email = await sendAutomationEmail({
        templateId: "follow-up-reminder",
        toSynthetic: "ops+synthetic@brightline.local",
        subject: "Follow-up reminder",
        bodyPreview: `Follow-up due for lead ${leadId}`,
        idempotencyKey: `email:follow_up:${occurrence}`,
        db: ctx.db,
      });
      return { ok: true, meta: { notification: note, email } };
    },
  },
  {
    id: "lead_converted_onboarding",
    version: 1,
    trigger: "lead.converted",
    enabled: true,
    purpose: "Confirm onboarding after conversion (does not regenerate tasks)",
    maxAttempts: 3,
    timeoutMs: 8_000,
    async handler(ctx) {
      const leadId = ctx.envelope.entityId;
      const projectId =
        typeof ctx.envelope.payload.projectId === "string"
          ? ctx.envelope.payload.projectId
          : null;
      const note = await notifyInternal(ctx.db, {
        kind: "automation.notification",
        title: `onboarding:${leadId}`,
        body: "Lead converted — client/project onboarding recorded",
        projectId,
        effectKey: `onboarding:${leadId}`,
        payload: {
          eventType: "lead.converted",
          leadId,
          projectId,
          href: projectId ? `/admin/projects/${projectId}` : `/admin/studio-leads/${leadId}`,
        },
      });
      return { ok: true, meta: { notification: note } };
    },
  },
  {
    id: "gallery_approved_notify",
    version: 1,
    trigger: "gallery.approved",
    enabled: true,
    purpose: "Notify operator of client gallery approval — no auto delivery",
    maxAttempts: 5,
    timeoutMs: 8_000,
    async handler(ctx) {
      const galleryId = ctx.envelope.entityId;
      const projectId =
        typeof ctx.envelope.payload.projectId === "string"
          ? ctx.envelope.payload.projectId
          : null;
      const note = await notifyInternal(ctx.db, {
        kind: "automation.notification",
        title: `gallery_approved:${galleryId}`,
        body: "Gallery approved — prepare delivery review (manual)",
        projectId,
        effectKey: `gallery_approved:${galleryId}`,
        payload: {
          eventType: "gallery.approved",
          galleryId,
          projectId,
          href: projectId
            ? `/admin/projects/${projectId}/collaboration`
            : "/admin/studio-leads",
        },
      });
      const hook = await deliverSignedWebhook({
        eventId: ctx.eventId,
        eventType: "gallery.approved",
        body: { galleryId, projectId },
        destination: "n8n",
        idempotencyKey: `hook:gallery_approved:${galleryId}`,
        db: ctx.db,
      });
      return { ok: true, meta: { notification: note, webhook: hook, autoDelivery: false } };
    },
  },
  {
    id: "ai_analysis_ready",
    version: 1,
    trigger: "ai.analysis_completed",
    enabled: true,
    purpose: "Notify operator that AI analysis awaits human review",
    maxAttempts: 3,
    timeoutMs: 8_000,
    async handler(ctx) {
      const leadId =
        typeof ctx.envelope.payload.leadId === "string"
          ? ctx.envelope.payload.leadId
          : ctx.envelope.entityId;
      const note = await notifyInternal(ctx.db, {
        kind: "automation.notification",
        title: `ai_ready:${ctx.envelope.entityId}`,
        body: "AI analysis completed — human review required",
        effectKey: `ai_ready:${ctx.envelope.entityId}`,
        payload: {
          eventType: "ai.analysis_completed",
          executionId: ctx.envelope.entityId,
          leadId,
          href: `/admin/studio-leads/${leadId}`,
        },
      });
      return { ok: true, meta: { notification: note, autoAccept: false } };
    },
  },
  {
    id: "invoice_issued_notify",
    version: 1,
    trigger: "invoice.issued",
    enabled: true,
    purpose: "Record invoice issued for reporting — mock communication only",
    maxAttempts: 3,
    timeoutMs: 8_000,
    async handler(ctx) {
      const invoiceId = ctx.envelope.entityId;
      const projectId =
        typeof ctx.envelope.payload.projectId === "string"
          ? ctx.envelope.payload.projectId
          : null;
      const note = await notifyInternal(ctx.db, {
        kind: "automation.notification",
        title: `invoice_issued:${invoiceId}`,
        body: "TEST invoice issued — not payable; available for reporting",
        projectId,
        effectKey: `invoice_issued:${invoiceId}`,
        payload: {
          eventType: "invoice.issued",
          invoiceId,
          projectId,
          test: true,
        },
      });
      const email = await sendAutomationEmail({
        templateId: "invoice-status",
        toSynthetic: "ops+synthetic@brightline.local",
        subject: "TEST invoice issued",
        bodyPreview: `Invoice ${invoiceId} issued (TEST — NOT PAYABLE)`,
        idempotencyKey: `email:invoice_issued:${invoiceId}`,
        db: ctx.db,
      });
      return { ok: true, meta: { notification: note, email, paid: false } };
    },
  },
];

export function workflowsForEvent(eventType: string) {
  return AUTOMATION_REGISTRY.filter((w) => w.enabled && w.trigger === eventType);
}

export function getWorkflow(id: string) {
  return AUTOMATION_REGISTRY.find((w) => w.id === id) ?? null;
}
