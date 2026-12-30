import { z } from "zod";
import {
  CuidOrUuidSchema,
  EmailSchema,
  MoneyDecimalSchema,
  ServiceCategorySchema,
} from "./common";

export const CreateClientInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: EmailSchema.optional(),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(200).optional(),
  leadId: CuidOrUuidSchema.optional(),
});

export const AssetMetadataInputSchema = z.object({
  projectId: CuidOrUuidSchema,
  filename: z.string().trim().min(1).max(500),
  r2KeyFull: z.string().trim().min(1).max(1000),
  contentType: z.string().trim().max(100).optional(),
  bytes: z.number().int().nonnegative().optional(),
});

export const CreateInvoiceInputSchema = z.object({
  clientId: CuidOrUuidSchema,
  projectId: CuidOrUuidSchema.optional(),
  currency: z.string().length(3).default("USD"),
  amount: MoneyDecimalSchema,
  serviceCategory: ServiceCategorySchema.optional(),
});
