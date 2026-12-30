import { describe, expect, it } from "vitest";
import {
  WORKFLOW_TEMPLATES,
  resolveWorkflowTemplateKey,
  templateLabelKey,
} from "./templates";

describe("workflow templates", () => {
  it("defines three Bright Line category templates with 10 tasks each", () => {
    expect(Object.keys(WORKFLOW_TEMPLATES)).toEqual([
      "architecture_real_estate",
      "campaign_advertising",
      "corporate_executive",
    ]);
    for (const key of Object.keys(WORKFLOW_TEMPLATES) as Array<
      keyof typeof WORKFLOW_TEMPLATES
    >) {
      expect(WORKFLOW_TEMPLATES[key].tasks).toHaveLength(10);
    }
  });

  it("resolves serviceType heuristics", () => {
    expect(resolveWorkflowTemplateKey("Campaign advertising")).toBe(
      "campaign_advertising"
    );
    expect(resolveWorkflowTemplateKey("Corporate headshots")).toBe(
      "corporate_executive"
    );
    expect(resolveWorkflowTemplateKey(null)).toBe("architecture_real_estate");
  });

  it("builds stable template labels", () => {
    expect(templateLabelKey("campaign_advertising")).toBe(
      "onboarding-template:campaign_advertising"
    );
  });
});
