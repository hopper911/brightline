import { z } from "zod";

export const SERVICE_CATEGORIES = [
  "architecture_real_estate",
  "campaign_advertising",
  "corporate_executive",
  "other",
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

const str = (max: number) => z.string().max(max);
const strNull = (max: number) => z.union([str(max), z.null()]);

export const InquiryAnalysisV1Schema = z.object({
  schemaVersion: z.literal(1),
  inquirySummary: str(800),
  recommendedServiceCategory: z.enum(SERVICE_CATEGORIES),
  extracted: z.object({
    projectType: strNull(200),
    projectScope: strNull(1000),
    requestedProductionDate: strNull(80),
    location: strNull(200),
    estimatedBudget: strNull(80),
    deliverables: strNull(500),
    clientExpectations: strNull(800),
    schedulingConstraints: strNull(500),
  }),
  /** Explicitly customer-stated facts only (no invention). */
  facts: z.array(str(300)).max(20),
  /** AI recommendations — never treat as customer facts. */
  recommendations: z.array(str(300)).max(20),
  missingInformation: z.array(str(300)).max(15),
  operationalRisks: z.array(str(300)).max(10),
  suggestedPriority: z.enum(["low", "medium", "high", "unknown"]),
  recommendedNextSteps: z.array(str(300)).max(10),
  clarifyingQuestions: z.array(str(300)).max(10),
  evidenceReferences: z
    .array(
      z.object({
        claim: str(200),
        source: z.enum(["inquiry_message", "structured_field", "unknown"]),
        field: strNull(80),
      })
    )
    .max(20),
  qualificationAssist: z.object({
    serviceCompatibility: z.enum(["fit", "partial", "poor", "unknown"]),
    completeness: z.enum(["complete", "partial", "incomplete", "unknown"]),
    supportingReasons: z.array(str(300)).max(10),
  }),
});

export type InquiryAnalysisV1 = z.infer<typeof InquiryAnalysisV1Schema>;

export function parseInquiryAnalysis(raw: unknown): InquiryAnalysisV1 {
  return InquiryAnalysisV1Schema.parse(raw);
}
