/**
 * Day 5 — lightweight production workflow templates for Bright Line categories.
 * Generates StudioTask rows; repeat-safe via label `onboarding-template:{key}`.
 */

export type WorkflowTemplateKey =
  | "architecture_real_estate"
  | "campaign_advertising"
  | "corporate_executive";

export type WorkflowTaskDef = {
  title: string;
  description: string;
  sortOrder: number;
};

export const WORKFLOW_TEMPLATES: Record<
  WorkflowTemplateKey,
  { label: string; tasks: WorkflowTaskDef[] }
> = {
  architecture_real_estate: {
    label: "Architecture & real estate",
    tasks: [
      { sortOrder: 10, title: "Confirm project requirements", description: "Review inquiry scope, access, and deliverables." },
      { sortOrder: 20, title: "Verify property access", description: "Confirm keys, contacts, and site constraints." },
      { sortOrder: 30, title: "Confirm production date", description: "Lock shoot date with client and crew." },
      { sortOrder: 40, title: "Prepare photography equipment", description: "Pack and test cameras, lenses, lighting." },
      { sortOrder: 50, title: "Complete photography session", description: "Execute on-site architecture capture." },
      { sortOrder: 60, title: "Ingest photography assets", description: "Import and back up session files." },
      { sortOrder: 70, title: "Process and retouch images", description: "Select and retouch delivery set." },
      { sortOrder: 80, title: "Prepare client review gallery", description: "Publish review gallery for client feedback." },
      { sortOrder: 90, title: "Obtain client approval", description: "Collect final selection / approval." },
      { sortOrder: 100, title: "Deliver final assets", description: "Hand off approved finals to client." },
    ],
  },
  campaign_advertising: {
    label: "Campaign & advertising",
    tasks: [
      { sortOrder: 10, title: "Confirm creative brief", description: "Align on campaign goals and usage." },
      { sortOrder: 20, title: "Establish visual direction", description: "References, mood, and brand constraints." },
      { sortOrder: 30, title: "Confirm shot list", description: "Finalize frames and talent/product needs." },
      { sortOrder: 40, title: "Coordinate production logistics", description: "Location, crew, permits, schedule." },
      { sortOrder: 50, title: "Complete photography session", description: "Execute campaign production." },
      { sortOrder: 60, title: "Ingest production assets", description: "Import and organize session media." },
      { sortOrder: 70, title: "Process selected images", description: "Edit selects for review." },
      { sortOrder: 80, title: "Prepare client review", description: "Share review set with stakeholders." },
      { sortOrder: 90, title: "Complete authorized revisions", description: "Apply approved revision rounds." },
      { sortOrder: 100, title: "Deliver final campaign assets", description: "Package and deliver finals." },
    ],
  },
  corporate_executive: {
    label: "Corporate & executive",
    tasks: [
      { sortOrder: 10, title: "Confirm participant requirements", description: "Headcount, wardrobe, and brand guidelines." },
      { sortOrder: 20, title: "Coordinate session schedule", description: "Book slots and buffer times." },
      { sortOrder: 30, title: "Confirm photography location", description: "Office / studio logistics." },
      { sortOrder: 40, title: "Prepare production equipment", description: "Lighting and portrait kit ready." },
      { sortOrder: 50, title: "Complete portrait session", description: "Capture executive / corporate portraits." },
      { sortOrder: 60, title: "Ingest photography assets", description: "Import and back up files." },
      { sortOrder: 70, title: "Retouch selected images", description: "Retouch approved selects." },
      { sortOrder: 80, title: "Prepare client review", description: "Publish review gallery." },
      { sortOrder: 90, title: "Obtain final approval", description: "Confirm final portrait set." },
      { sortOrder: 100, title: "Deliver final portraits", description: "Deliver approved files." },
    ],
  },
};

export function resolveWorkflowTemplateKey(
  serviceType: string | null | undefined
): WorkflowTemplateKey {
  const t = (serviceType ?? "").toLowerCase();
  if (t.includes("campaign") || t.includes("advertis") || t === "campaign_advertising") {
    return "campaign_advertising";
  }
  if (t.includes("corporate") || t.includes("executive") || t === "corporate_executive") {
    return "corporate_executive";
  }
  return "architecture_real_estate";
}

export function templateLabelKey(key: WorkflowTemplateKey) {
  return `onboarding-template:${key}`;
}
