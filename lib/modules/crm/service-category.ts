import type { z } from "zod";
import { ServiceCategorySchema } from "@/lib/shared/contracts/common";

type ServiceCategory = z.infer<typeof ServiceCategorySchema>;

/** Map public contact projectType free text → canonical service category. */
export function mapProjectTypeToService(
  projectType: string | undefined | null
): ServiceCategory | undefined {
  if (!projectType?.trim()) return undefined;
  const t = projectType.trim().toLowerCase();
  if (
    t.includes("architect") ||
    t.includes("real estate") ||
    t.includes("property") ||
    t === "architecture"
  ) {
    return "architecture_real_estate";
  }
  if (
    t.includes("campaign") ||
    t.includes("advertis") ||
    t.includes("brand") ||
    t.includes("lookbook")
  ) {
    return "campaign_advertising";
  }
  if (
    t.includes("corporate") ||
    t.includes("executive") ||
    t.includes("headshot") ||
    t.includes("portrait")
  ) {
    return "corporate_executive";
  }
  return "other";
}

export function isSupportedServiceCategory(value: string): boolean {
  return ServiceCategorySchema.safeParse(value).success;
}
