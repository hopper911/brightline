import type { LeadStatus, Prisma, PrismaClient } from "@prisma/client";
import { Prisma as PrismaNS } from "@prisma/client";
import {
  CreateLeadInputSchema,
  type CreateLeadInput,
} from "@/lib/shared/contracts/crm";
import {
  validationError,
  notFoundError,
  conflictError,
} from "@/lib/shared/errors/app-error";
import { createLogger } from "@/lib/shared/logging/logger";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireRead, requireWrite } from "@/lib/shared/authz/roles";
import { assertLeadTransition } from "@/lib/shared/lifecycle/assert-transition";
import { recordLeadActivity } from "@/lib/modules/crm/activity";
import { mapProjectTypeToService } from "@/lib/modules/crm/service-category";
import { publishBusinessEvent } from "@/lib/modules/automation/events/publish";

export type CrmDb = Pick<
  PrismaClient,
  "studioLead" | "studioNotification" | "domainOutbox" | "$transaction"
>;

export type CreateLeadResult = {
  leadId: string;
  status: LeadStatus;
  created: boolean;
};

export type PublicInquiryInput = {
  name: string;
  email: string;
  message: string;
  company?: string;
  projectType?: string;
  budget?: string;
  location?: string;
  timeline?: string;
  idempotencyKey?: string;
  correlationId?: string;
};

type LeadIdemRow = {
  id: string;
  status: LeadStatus;
  email: string;
  name: string;
  message: string | null;
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function normalizeIdempotencyKey(key: string) {
  return key.trim().slice(0, 120);
}

function payloadsConflict(
  existing: LeadIdemRow,
  next: { email: string; name: string; message: string }
) {
  if (normalizeEmail(existing.email) !== next.email) return true;
  if (existing.name.trim().toLowerCase() !== next.name.trim().toLowerCase()) {
    return true;
  }
  const existingMsg = (existing.message ?? "").trim();
  const nextMsg = next.message.trim();
  if (existingMsg && nextMsg && existingMsg !== nextMsg) return true;
  return false;
}

async function findByIdempotencyKey(
  db: Pick<PrismaClient, "studioLead">,
  key: string
): Promise<LeadIdemRow | null> {
  // Prefer dedicated unique column (post-migration). Fall back to legacy idem: inquirySource.
  try {
    const byKey = await db.studioLead.findUnique({
      where: { idempotencyKey: key },
      select: { id: true, status: true, email: true, name: true, message: true },
    });
    if (byKey) return byKey;
  } catch (err) {
    // Stale Prisma client without idempotencyKey still validates args at runtime.
    if (!(err instanceof PrismaNS.PrismaClientValidationError)) throw err;
  }

  return db.studioLead.findFirst({
    where: { inquirySource: `idem:${key}` },
    select: { id: true, status: true, email: true, name: true, message: true },
  });
}

/**
 * Persist a StudioLead. Pass a Prisma client (or test mock).
 * Idempotency uses StudioLead.idempotencyKey (unique) when present.
 */
export async function createLead(
  db: Pick<PrismaClient, "studioLead">,
  actor: AuthzActor,
  raw: CreateLeadInput & { idempotencyKey?: string }
): Promise<CreateLeadResult> {
  requireWrite(actor, { type: "lead" });
  const parsed = CreateLeadInputSchema.safeParse(raw);
  if (!parsed.success) {
    throw validationError("Invalid lead input", parsed.error.flatten());
  }
  const data = parsed.data;
  const email = normalizeEmail(data.email);
  const name = data.name.trim();
  const message = data.message.trim();
  const log = createLogger({
    module: "crm",
    correlationId: data.correlationId,
  });

  const idempotencyKey = raw.idempotencyKey?.trim()
    ? normalizeIdempotencyKey(raw.idempotencyKey)
    : null;

  // Business attribution stays on inquirySource (not unique).
  const inquirySource = data.inquirySource?.trim() || null;

  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(db, idempotencyKey);
    if (existing) {
      if (payloadsConflict(existing, { email, name, message })) {
        throw conflictError(
          "Idempotency key already used with a different inquiry payload",
          data.correlationId
        );
      }
      log.info("createLead.idempotentHit", { leadId: existing.id });
      return { leadId: existing.id, status: existing.status, created: false };
    }
  }

  try {
    const lead = await db.studioLead.create({
      data: {
        name,
        email,
        company: data.company?.trim() || null,
        phone: data.phone?.trim() || null,
        message,
        inquirySource,
        idempotencyKey,
        serviceType: data.serviceCategory ?? null,
        status: "NEW",
      } as Prisma.StudioLeadCreateInput,
      select: { id: true, status: true },
    });

    log.info("createLead", { leadId: lead.id, entityType: "StudioLead" });
    return { leadId: lead.id, status: lead.status, created: true };
  } catch (err) {
    // Concurrent duplicate insert on unique idempotencyKey
    if (
      err instanceof PrismaNS.PrismaClientKnownRequestError &&
      err.code === "P2002" &&
      idempotencyKey
    ) {
      const existing = await findByIdempotencyKey(db, idempotencyKey);
      if (existing) {
        if (payloadsConflict(existing, { email, name, message })) {
          throw conflictError(
            "Idempotency key already used with a different inquiry payload",
            data.correlationId
          );
        }
        log.info("createLead.idempotentRace", { leadId: existing.id });
        return {
          leadId: existing.id,
          status: existing.status,
          created: false,
        };
      }
    }
    throw err;
  }
}

/** Public website inquiry → authoritative StudioLead (system actor). */
export async function createLeadFromPublicInquiry(
  db: CrmDb,
  input: PublicInquiryInput
): Promise<CreateLeadResult> {
  const actor: AuthzActor = { role: "automation" };
  const serviceCategory = mapProjectTypeToService(input.projectType);
  const messageParts = [
    input.message.trim(),
    input.location ? `Location: ${input.location.trim()}` : null,
  ].filter(Boolean);

  const result = await createLead(db, actor, {
    name: input.name,
    email: input.email,
    company: input.company,
    message: messageParts.join("\n\n"),
    serviceCategory,
    inquirySource: "website_contact",
    idempotencyKey: input.idempotencyKey,
    correlationId: input.correlationId,
  });

  // Enrich budget/timeline when newly created
  if (result.created) {
    await db.studioLead.update({
      where: { id: result.leadId },
      data: {
        budgetRange: input.budget?.trim() || null,
        timeline: input.timeline?.trim() || null,
      },
    });
    await recordLeadActivity(db, {
      leadId: result.leadId,
      eventType: "lead.created",
      actor: "public_inquiry",
      meta: { source: "website_contact" },
      correlationId: input.correlationId,
    });
    await publishBusinessEvent(db, {
      eventType: "lead.created",
      entityType: "StudioLead",
      entityId: result.leadId,
      idempotencyKey: `lead.created:${result.leadId}`,
      producingModule: "crm.public_inquiry",
      correlationId: input.correlationId,
      payload: { source: "website_contact" },
    });
  }

  return result;
}

export async function getLeadById(db: CrmDb, actor: AuthzActor, id: string) {
  requireRead(actor, { type: "lead", id });
  const lead = await db.studioLead.findUnique({
    where: { id },
    include: {
      convertedClient: { select: { id: true, companyName: true } },
      convertedProject: { select: { id: true, title: true, slug: true } },
    },
  });
  if (!lead) throw notFoundError("Lead not found");
  return lead;
}

export async function listLeads(
  db: CrmDb,
  actor: AuthzActor,
  opts: {
    q?: string;
    status?: LeadStatus;
    followUpOverdue?: boolean;
    take?: number;
  } = {}
) {
  requireRead(actor, { type: "lead" });
  const where: Prisma.StudioLeadWhereInput = {};
  if (opts.status) where.status = opts.status;
  if (opts.q?.trim()) {
    const q = opts.q.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { company: { contains: q, mode: "insensitive" } },
    ];
  }
  if (opts.followUpOverdue) {
    where.followUpDate = { lt: new Date() };
    where.status = { notIn: ["WON", "LOST", "ARCHIVED"] };
  }
  return db.studioLead.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    take: Math.min(opts.take ?? 200, 200),
    include: {
      convertedClient: { select: { id: true, companyName: true } },
      convertedProject: { select: { id: true, title: true, slug: true } },
    },
  });
}

export async function updateLeadStatus(
  db: CrmDb,
  actor: AuthzActor,
  input: {
    leadId: string;
    to: LeadStatus;
    note?: string;
    correlationId?: string;
  }
) {
  requireWrite(actor, { type: "lead", id: input.leadId });
  const existing = await db.studioLead.findUnique({ where: { id: input.leadId } });
  if (!existing) throw notFoundError("Lead not found");

  assertLeadTransition(existing.status, input.to, input.correlationId);

  const notes =
    input.note?.trim()
      ? `${existing.notes ? `${existing.notes}\n\n` : ""}[${new Date().toISOString()}] ${input.note.trim()}`
      : existing.notes;

  const lead = await db.studioLead.update({
    where: { id: input.leadId },
    data: { status: input.to, notes },
  });

  await recordLeadActivity(db, {
    leadId: lead.id,
    eventType: "lead.status_changed",
    actor: actor.subjectId ?? actor.role,
    meta: { from: existing.status, to: input.to },
    correlationId: input.correlationId,
  });

  if (input.to === "QUALIFIED") {
    await recordLeadActivity(db, {
      leadId: lead.id,
      eventType: "lead.qualified",
      actor: actor.subjectId ?? actor.role,
      correlationId: input.correlationId,
    });
    await publishBusinessEvent(db, {
      eventType: "lead.qualified",
      entityType: "StudioLead",
      entityId: lead.id,
      idempotencyKey: `lead.qualified:${lead.id}`,
      producingModule: "crm.status",
      correlationId: input.correlationId,
      payload: { from: existing.status, to: input.to },
    });
  }

  return lead;
}

export async function addLeadNote(
  db: CrmDb,
  actor: AuthzActor,
  input: { leadId: string; note: string; correlationId?: string }
) {
  requireWrite(actor, { type: "lead", id: input.leadId });
  const note = input.note.trim();
  if (!note) throw validationError("Note is required");
  const existing = await db.studioLead.findUnique({ where: { id: input.leadId } });
  if (!existing) throw notFoundError("Lead not found");

  const stamped = `[${new Date().toISOString()}] ${note}`;
  const lead = await db.studioLead.update({
    where: { id: input.leadId },
    data: {
      notes: existing.notes ? `${existing.notes}\n\n${stamped}` : stamped,
    },
  });

  await recordLeadActivity(db, {
    leadId: lead.id,
    eventType: "lead.note_added",
    actor: actor.subjectId ?? actor.role,
    meta: { preview: note.slice(0, 120) },
    correlationId: input.correlationId,
  });

  return lead;
}

export async function setFollowUpDate(
  db: CrmDb,
  actor: AuthzActor,
  input: {
    leadId: string;
    followUpDate: Date | null;
    correlationId?: string;
  }
) {
  requireWrite(actor, { type: "lead", id: input.leadId });
  const existing = await db.studioLead.findUnique({ where: { id: input.leadId } });
  if (!existing) throw notFoundError("Lead not found");

  const lead = await db.studioLead.update({
    where: { id: input.leadId },
    data: { followUpDate: input.followUpDate },
  });

  await recordLeadActivity(db, {
    leadId: lead.id,
    eventType: "lead.follow_up_scheduled",
    actor: actor.subjectId ?? actor.role,
    meta: {
      followUpDate: input.followUpDate?.toISOString() ?? null,
    },
    correlationId: input.correlationId,
  });

  return lead;
}

export function isFollowUpOverdue(followUpDate: Date | null | undefined, now = new Date()) {
  if (!followUpDate) return false;
  return followUpDate.getTime() < now.getTime();
}

export async function getLeadSummaryCounts(db: CrmDb, actor: AuthzActor) {
  requireRead(actor, { type: "lead" });
  const now = new Date();
  const [neu, reviewed, qualified, followUpNeeded, won, lost, overdueFollowUps] =
    await Promise.all([
      db.studioLead.count({ where: { status: "NEW" } }),
      db.studioLead.count({ where: { status: "REVIEWED" } }),
      db.studioLead.count({ where: { status: "QUALIFIED" } }),
      db.studioLead.count({ where: { status: "FOLLOW_UP_NEEDED" } }),
      db.studioLead.count({ where: { status: "WON" } }),
      db.studioLead.count({ where: { status: "LOST" } }),
      db.studioLead.count({
        where: {
          followUpDate: { lt: now },
          status: { notIn: ["WON", "LOST", "ARCHIVED"] },
        },
      }),
    ]);
  return {
    new: neu,
    contacted: reviewed,
    qualified,
    followUpNeeded,
    converted: won,
    lost,
    overdueFollowUps,
  };
}

export const CrmService = {
  createLead,
  createLeadFromPublicInquiry,
  getLeadById,
  listLeads,
  updateLeadStatus,
  addLeadNote,
  setFollowUpDate,
  isFollowUpOverdue,
  getLeadSummaryCounts,
};
