import { z } from "zod";
import { CuidOrUuidSchema, CorrelationIdSchema, ServiceCategorySchema } from "./common";

export const ProjectStatusSchema = z.enum([
  "INQUIRY",
  "PLANNED",
  "SCHEDULED",
  "SHOT",
  "INGESTING",
  "EDITING",
  "PROOF_READY",
  "CLIENT_REVIEWING",
  "FINAL_APPROVED",
  "DELIVERED",
  "CASE_STUDY_DRAFT",
  "PUBLISHED",
  "ARCHIVED",
]);

export const ProjectTransitionInputSchema = z.object({
  projectId: CuidOrUuidSchema,
  from: ProjectStatusSchema,
  to: ProjectStatusSchema,
  correlationId: CorrelationIdSchema.optional(),
});

export type ProjectTransitionInput = z.infer<typeof ProjectTransitionInputSchema>;

export const CreateProjectInputSchema = z.object({
  title: z.string().trim().min(1).max(300),
  clientName: z.string().trim().min(1).max(200),
  clientId: CuidOrUuidSchema.optional(),
  category: z.string().trim().min(1).max(100).or(ServiceCategorySchema),
  location: z.string().trim().max(200).optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional(),
  correlationId: CorrelationIdSchema.optional(),
});

export type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;
