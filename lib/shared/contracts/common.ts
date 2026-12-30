import { z } from "zod";

export const CuidOrUuidSchema = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

export const EmailSchema = z.string().trim().email().max(320);

export const ServiceCategorySchema = z.enum([
  "architecture_real_estate",
  "campaign_advertising",
  "corporate_executive",
  "other",
]);

/** Money as decimal string with up to 2 fractional digits (avoid float). */
export const MoneyDecimalSchema = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, "Invalid money amount")
  .refine((v) => Number(v) >= 0, "Money must be non-negative");

export const IsoDateSchema = z.string().datetime({ offset: true }).or(z.string().date());

export const PaginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const CorrelationIdSchema = z.string().uuid().or(z.string().min(8).max(64));
