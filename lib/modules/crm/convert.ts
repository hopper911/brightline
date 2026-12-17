import type { LeadStatus, Prisma, PrismaClient } from "@prisma/client";
import { slugify } from "@/lib/slugify";
import { ensureUniqueStudioSlug } from "@/lib/studio/studio-project-cms";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireWrite } from "@/lib/shared/authz/roles";
import {
  notFoundError,
  validationError,
  invalidStateTransitionError,
} from "@/lib/shared/errors/app-error";
import { assertLeadTransition } from "@/lib/shared/lifecycle/assert-transition";
import { createLogger } from "@/lib/shared/logging/logger";
import { recordLeadActivity } from "@/lib/modules/crm/activity";
import { generateProjectTasksFromTemplate } from "@/lib/modules/onboarding/generate-tasks";
import type { WorkflowTemplateKey } from "@/lib/modules/onboarding/templates";
import { publishBusinessEvent } from "@/lib/modules/automation/events/publish";

export type ConvertDb = Pick<
  PrismaClient,
  | "studioLead"
  | "studioClient"
  | "studioProject"
  | "studioProjectStageHistory"
  | "studioNotification"
  | "studioTask"
  | "studioScheduleEvent"
  | "domainOutbox"
  | "$transaction"
>;

export type ConvertQualifiedLeadResult = {
  convertedClientId: string;
  convertedProjectId: string;
  leadId: string;
  leadStatus: LeadStatus;
  created: boolean;
};

/**
 * Server-side conversion gate: QUALIFIED → WON + StudioClient + StudioProject.
 * Idempotent when already linked. Rejects ineligible statuses even if API is called directly.
 */
export async function convertQualifiedLead(
  db: ConvertDb,
  actor: AuthzActor,
  input: {
    leadId: string;
    correlationId?: string;
    /** Optional overrides (Day 5 onboarding). */
    projectTitle?: string;
    companyName?: string;
    location?: string;
    productionDate?: string | null;
    deliveryDate?: string | null;
    workflowTemplate?: WorkflowTemplateKey;
  }
): Promise<ConvertQualifiedLeadResult> {
  requireWrite(actor, { type: "lead", id: input.leadId });

  const log = createLogger({
    module: "crm.convert",
    correlationId: input.correlationId,
  });

  const lead = await db.studioLead.findUnique({ where: { id: input.leadId } });
  if (!lead) throw notFoundError("Lead not found", input.correlationId);

  // Idempotent completed conversion
  if (lead.convertedClientId && lead.convertedProjectId) {
    log.info("convert.idempotentHit", {
      leadId: lead.id,
      convertedClientId: lead.convertedClientId,
      convertedProjectId: lead.convertedProjectId,
    });
    return {
      convertedClientId: lead.convertedClientId,
      convertedProjectId: lead.convertedProjectId,
      leadId: lead.id,
      leadStatus: lead.status,
      created: false,
    };
  }

  if (lead.status !== "QUALIFIED") {
    throw invalidStateTransitionError(
      lead.status,
      "WON",
      input.correlationId
    );
  }

  // Validate lifecycle allows QUALIFIED → WON
  assertLeadTransition(lead.status, "WON", input.correlationId);

  const companyName =
    input.companyName?.trim() ||
    lead.company?.trim() ||
    `${lead.name.trim() || "Client"} (Lead)`;

  const projectTitle =
    input.projectTitle?.trim() || `${companyName} — Studio Project`;
  const baseSlug = slugify(projectTitle) || "project";
  const slug = await ensureUniqueStudioSlug(baseSlug);

  const opening = "Draft created from a converted lead.";
  const contextText =
    lead.message?.trim() ||
    "Converted from Studio Lead. Add full context, approach, and highlights before publishing.";
  const approach =
    "Define shot list, schedule, and delivery requirements based on the lead’s notes.";
  const highlight =
    "This project record was created automatically from a Studio Lead conversion.";
  const closing = "Next: confirm scope and move status forward.";

  const result = await db.$transaction(async (tx) => {
    const client =
      (lead.convertedClientId
        ? await tx.studioClient.findUnique({
            where: { id: lead.convertedClientId },
          })
        : null) ??
      (await tx.studioClient.create({
        data: {
          companyName,
          primaryContactName: lead.name,
          email: lead.email,
          phone: lead.phone,
          notes: "Created by Studio Lead conversion.",
          isActive: true,
        },
      }));

    if (!client) {
      throw validationError("Failed to resolve client for conversion");
    }

    const project =
      (lead.convertedProjectId
        ? await tx.studioProject.findUnique({
            where: { id: lead.convertedProjectId },
          })
        : null) ??
      (await tx.studioProject.create({
        data: {
          title: projectTitle,
          slug,
          clientId: client.id,
          client: client.companyName,
          category: lead.serviceType?.trim() || "Studio",
          subcategory: null,
          location: input.location?.trim() || "TBD",
          year: new Date().getFullYear(),
          status: "INQUIRY",
          pillar: null,
          summary: `Converted from lead: ${lead.email}`,
          notes:
            "Auto-created from StudioLead conversion. Update fields before publishing.",
          shootDate: input.productionDate
            ? new Date(input.productionDate)
            : null,
          deliveryDate: input.deliveryDate
            ? new Date(input.deliveryDate)
            : null,
          isPublicReady: false,
          opening,
          context: contextText,
          approach,
          highlight,
          closing,
          featured: false,
          published: false,
          gallery: [],
        },
      }));

    if (!project) {
      throw validationError("Failed to resolve project for conversion");
    }

    if (!lead.convertedProjectId) {
      await tx.studioProjectStageHistory.create({
        data: {
          studioProjectId: project.id,
          fromStatus: null,
          toStatus: "INQUIRY",
          source: "automation",
          metadata: { leadId: lead.id } as Prisma.InputJsonValue,
        },
      });
    }

    if (input.productionDate) {
      const startsAt = new Date(input.productionDate);
      if (!Number.isNaN(startsAt.getTime())) {
        await tx.studioScheduleEvent.create({
          data: {
            title: `${projectTitle} — Production`,
            kind: "SHOOT",
            startsAt,
            endsAt: new Date(startsAt.getTime() + 4 * 60 * 60 * 1000),
            studioProjectId: project.id,
            studioClientId: client.id,
          },
        });
      }
    }

    const tasks = await generateProjectTasksFromTemplate(tx, {
      projectId: project.id,
      clientId: client.id,
      serviceType: lead.serviceType,
      templateKey: input.workflowTemplate,
    });

    const updatedLead = await tx.studioLead.update({
      where: { id: lead.id },
      data: {
        status: "WON",
        convertedClientId: client.id,
        convertedProjectId: project.id,
      },
    });

    await recordLeadActivity(tx, {
      leadId: lead.id,
      eventType: "lead.converted",
      actor: actor.subjectId ?? actor.role,
      meta: {
        convertedClientId: client.id,
        convertedProjectId: project.id,
        workflowTemplate: tasks.templateKey,
        tasksGenerated: tasks.taskCount,
      },
      correlationId: input.correlationId,
    });

    await publishBusinessEvent(tx, {
      eventType: "lead.converted",
      entityType: "StudioLead",
      entityId: lead.id,
      idempotencyKey: `lead.converted:${lead.id}`,
      producingModule: "crm.convert",
      correlationId: input.correlationId,
      payload: {
        clientId: client.id,
        projectId: project.id,
        tasksGenerated: tasks.taskCount,
      },
    });

    return { client, project, lead: updatedLead };
  });

  log.info("convert.success", {
    leadId: result.lead.id,
    convertedClientId: result.client.id,
    convertedProjectId: result.project.id,
  });

  return {
    convertedClientId: result.client.id,
    convertedProjectId: result.project.id,
    leadId: result.lead.id,
    leadStatus: result.lead.status,
    created: true,
  };
}
