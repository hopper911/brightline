import { describe, expect, it, vi } from "vitest";
import { generateProjectTasksFromTemplate } from "./generate-tasks";
import { templateLabelKey } from "./templates";

describe("generateProjectTasksFromTemplate", () => {
  it("creates architecture checklist when no template label exists", async () => {
    const create = vi.fn().mockResolvedValue({ id: "t1" });
    const db = {
      studioTask: {
        findFirst: vi.fn().mockResolvedValue(null),
        create,
      },
    };

    const result = await generateProjectTasksFromTemplate(db as never, {
      projectId: "proj_1",
      clientId: "client_1",
      serviceType: "architecture_real_estate",
    });

    expect(result.created).toBe(true);
    expect(result.templateKey).toBe("architecture_real_estate");
    expect(result.taskCount).toBe(10);
    expect(create).toHaveBeenCalledTimes(10);
    expect(create.mock.calls[0][0].data.labels).toEqual([
      templateLabelKey("architecture_real_estate"),
    ]);
  });

  it("skips when template label already present (idempotent)", async () => {
    const create = vi.fn();
    const db = {
      studioTask: {
        findFirst: vi.fn().mockResolvedValue({ id: "existing" }),
        create,
      },
    };

    const result = await generateProjectTasksFromTemplate(db as never, {
      projectId: "proj_1",
      serviceType: "campaign_advertising",
    });

    expect(result).toEqual({
      created: false,
      templateKey: "campaign_advertising",
      taskCount: 0,
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("respects explicit workflowTemplate override", async () => {
    const create = vi.fn().mockResolvedValue({ id: "t1" });
    const db = {
      studioTask: {
        findFirst: vi.fn().mockResolvedValue(null),
        create,
      },
    };

    const result = await generateProjectTasksFromTemplate(db as never, {
      projectId: "proj_1",
      serviceType: "architecture_real_estate",
      templateKey: "corporate_executive",
    });

    expect(result.templateKey).toBe("corporate_executive");
    expect(result.taskCount).toBe(10);
  });
});
