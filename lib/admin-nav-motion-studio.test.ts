import { describe, expect, it } from "vitest";
import { normalizeAdminNavGroups } from "./admin-nav";

describe("Motion Studio admin nav", () => {
  it("appears even when an older sidebar configuration was saved", () => {
    const groups = normalizeAdminNavGroups([
      { id: "mirotech", label: "Mirotech", items: [{ id: "mirotech_hub", label: "Mirotech hub", href: "/admin/mirotech", visible: true }] },
    ]);
    const item = groups.flatMap((group) => group.items).find((entry) => entry.id === "motion_studio");
    expect(item).toMatchObject({ label: "Motion Studio", href: "/admin/motion-studio", visible: true });
  });
});
