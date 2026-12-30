import { z } from "zod";
import { SERVICE_CATEGORIES } from "./inquiry-analysis";

const str = (max: number) => z.string().max(max);
const strNull = (max: number) => z.union([str(max), z.null()]);

export const ProjectBriefV1Schema = z.object({
  schemaVersion: z.literal(1),
  projectTitle: str(200),
  projectSummary: str(1200),
  recommendedServiceCategory: z.enum(SERVICE_CATEGORIES),
  objectives: z.array(str(300)).max(12),
  scope: str(1500),
  deliverables: z.array(str(200)).max(20),
  productionConsiderations: z.array(str(300)).max(12),
  schedulingConsiderations: z.array(str(300)).max(12),
  creativeRequirements: z.array(str(300)).max(12),
  constraints: z.array(str(300)).max(12),
  assumptions: z.array(str(300)).max(12),
  outstandingQuestions: z.array(str(300)).max(12),
  recommendedNextSteps: z.array(str(300)).max(10),
  /** Customer-provided facts embedded in brief. */
  facts: z.array(str(300)).max(20),
  /** AI-generated recommendations. */
  recommendations: z.array(str(300)).max(20),
  proposedConvertPrefill: z.object({
    projectTitle: strNull(200),
    location: strNull(200),
    workflowTemplate: z.enum(SERVICE_CATEGORIES).nullable(),
  }),
});

export type ProjectBriefV1 = z.infer<typeof ProjectBriefV1Schema>;

export function parseProjectBrief(raw: unknown): ProjectBriefV1 {
  return ProjectBriefV1Schema.parse(raw);
}
