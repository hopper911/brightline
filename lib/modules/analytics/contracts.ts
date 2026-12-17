import { z } from "zod";

export const ANALYTICS_PRESETS = [
  "last_7_days",
  "last_30_days",
  "last_90_days",
  "current_month",
  "current_quarter",
  "current_year",
  "custom",
] as const;

export type AnalyticsPreset = (typeof ANALYTICS_PRESETS)[number];

export const AnalyticsFilterSchema = z
  .object({
    preset: z.enum(ANALYTICS_PRESETS).default("last_30_days"),
    start: z.string().datetime().optional(),
    end: z.string().datetime().optional(),
    serviceType: z.string().max(64).optional(),
    includeSynthetic: z.boolean().default(true),
    /** When false, exclude TEST invoices from “business” finance totals */
    includeTestInvoices: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.preset === "custom") {
      if (!v.start || !v.end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "custom range requires start and end",
        });
      }
    }
  });

export type AnalyticsFilters = z.infer<typeof AnalyticsFilterSchema>;

export type MetricValue =
  | { kind: "number"; value: number }
  | { kind: "percent"; value: number | null; denominator: number; numerator: number }
  | { kind: "money"; value: string | null; currency: string }
  | { kind: "na"; reason: string };

export type MetricResult = {
  id: string;
  displayName: string;
  value: MetricValue;
  asOf: string;
  definitionId: string;
};

export type AnalyticsEnvironmentBanner = {
  environment: "studio-os-dev" | "unknown";
  demonstrationData: true;
  label: string;
};

export type DateRangeResolved = {
  preset: AnalyticsPreset;
  startInclusive: Date;
  endExclusive: Date;
  timezone: "UTC";
  previousStartInclusive: Date;
  previousEndExclusive: Date;
};
