import { z } from "zod";
import { CorrelationIdSchema, EmailSchema, ServiceCategorySchema } from "./common";

export const CreateLeadInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: EmailSchema,
  company: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().min(1).max(10000),
  serviceCategory: ServiceCategorySchema.optional(),
  inquirySource: z.string().trim().max(100).optional(),
  correlationId: CorrelationIdSchema.optional(),
});

export type CreateLeadInput = z.infer<typeof CreateLeadInputSchema>;

export const LeadStatusSchema = z.enum([
  "NEW",
  "REVIEWED",
  "QUALIFIED",
  "FOLLOW_UP_NEEDED",
  "PROPOSAL_PENDING",
  "WON",
  "LOST",
  "ARCHIVED",
]);
