import type { Prisma, PrismaClient, StudioAiTaskType } from "@prisma/client";
import { parseInquiryAnalysis } from "./contracts/inquiry-analysis";
import { parseProjectBrief } from "./contracts/project-brief";

/** Fields AI acceptance may apply to authoritative CRM / onboarding prefills. */
export const ACCEPTED_FIELD_ALLOWLIST = [
  "serviceType",
  "notesAppend",
  "projectTitle",
  "location",
  "workflowTemplate",
] as const;

export type AcceptedFieldKey = (typeof ACCEPTED_FIELD_ALLOWLIST)[number];

export async function applyAcceptedFields(
  db: Pick<PrismaClient, "studioLead">,
  input: {
    leadId: string;
    taskType: StudioAiTaskType;
    result: Prisma.JsonValue | null | unknown;
    acceptedFieldKeys: string[];
  }
) {
  const keys = new Set(
    input.acceptedFieldKeys.filter((k) =>
      (ACCEPTED_FIELD_ALLOWLIST as readonly string[]).includes(k)
    )
  );

  const leadPatch: { serviceType?: string; notes?: string } = {};
  let convertPrefill: {
    projectTitle?: string;
    location?: string;
    workflowTemplate?: string;
  } | null = null;

  if (
    input.taskType === "INQUIRY_ANALYSIS" ||
    input.taskType === "QUALIFICATION_ASSIST"
  ) {
    const analysis = parseInquiryAnalysis(input.result);
    if (keys.has("serviceType")) {
      leadPatch.serviceType = analysis.recommendedServiceCategory;
    }
    if (keys.has("notesAppend")) {
      const lead = await db.studioLead.findUnique({
        where: { id: input.leadId },
        select: { notes: true },
      });
      const append = [
        "[AI accepted summary]",
        analysis.inquirySummary,
        analysis.missingInformation.length
          ? `Missing: ${analysis.missingInformation.join("; ")}`
          : null,
      ]
        .filter(Boolean)
        .join("\n");
      leadPatch.notes = [lead?.notes?.trim(), append].filter(Boolean).join("\n\n");
    }
  } else if (input.taskType === "PROJECT_BRIEF") {
    const brief = parseProjectBrief(input.result);
    if (keys.has("serviceType")) {
      leadPatch.serviceType = brief.recommendedServiceCategory;
    }
    if (keys.has("notesAppend")) {
      const lead = await db.studioLead.findUnique({
        where: { id: input.leadId },
        select: { notes: true },
      });
      const append = `[AI accepted brief]\n${brief.projectTitle}\n${brief.projectSummary}`;
      leadPatch.notes = [lead?.notes?.trim(), append].filter(Boolean).join("\n\n");
    }
    convertPrefill = {};
    if (keys.has("projectTitle") && brief.proposedConvertPrefill.projectTitle) {
      convertPrefill.projectTitle = brief.proposedConvertPrefill.projectTitle;
    }
    if (keys.has("location") && brief.proposedConvertPrefill.location) {
      convertPrefill.location = brief.proposedConvertPrefill.location;
    }
    if (keys.has("workflowTemplate") && brief.proposedConvertPrefill.workflowTemplate) {
      convertPrefill.workflowTemplate = brief.proposedConvertPrefill.workflowTemplate;
    }
    if (Object.keys(convertPrefill).length === 0) convertPrefill = null;
  }

  if (Object.keys(leadPatch).length) {
    await db.studioLead.update({
      where: { id: input.leadId },
      data: leadPatch,
    });
  }

  // Never mutate LeadStatus here.
  return { leadPatch, convertPrefill };
}
