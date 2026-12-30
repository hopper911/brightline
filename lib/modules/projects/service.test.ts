import { describe, expect, it, vi } from "vitest";
import { assertTransition, ProjectService } from "./service";
import { AppError } from "@/lib/shared/errors/app-error";

describe("ProjectService.assertTransition", () => {
  it("accepts legal transition", () => {
    expect(
      assertTransition({
        projectId: "proj_abc12345",
        from: "INQUIRY",
        to: "PLANNED",
      })
    ).toEqual({ from: "INQUIRY", to: "PLANNED" });
  });

  it("rejects illegal transition", () => {
    expect(() =>
      assertTransition({
        projectId: "proj_abc12345",
        from: "DELIVERED",
        to: "INQUIRY",
      })
    ).toThrow(AppError);
  });
});

describe("ProjectService.getProgress", () => {
  it("returns task completion percent", async () => {
    const db = {
      studioProject: {
        findUnique: vi.fn().mockResolvedValue({
          id: "proj_1",
          title: "Example",
          status: "INQUIRY",
          shootDate: null,
          deliveryDate: null,
        }),
      },
      studioTask: {
        count: vi
          .fn()
          .mockResolvedValueOnce(10)
          .mockResolvedValueOnce(4),
      },
    };

    const progress = await ProjectService.getProgress(db as never, "proj_1");
    expect(progress.taskProgress).toEqual({
      total: 10,
      done: 4,
      percent: 40,
    });
  });
});

describe("ProjectService.transitionStatus", () => {
  it("writes status + stage history when transition is legal", async () => {
    const update = vi.fn().mockResolvedValue({});
    const historyCreate = vi.fn().mockResolvedValue({});
    const db = {
      studioProject: {
        findUnique: vi.fn().mockResolvedValue({
          id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          status: "INQUIRY",
        }),
        update,
      },
      studioProjectStageHistory: { create: historyCreate },
      studioTask: { count: vi.fn() },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          studioProject: { update },
          studioProjectStageHistory: { create: historyCreate },
        })
      ),
    };

    const result = await ProjectService.transitionStatus(
      db as never,
      { role: "administrator", subjectId: "admin" },
      {
        projectId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        to: "PLANNED",
      }
    );

    expect(result.changed).toBe(true);
    expect(update).toHaveBeenCalled();
    expect(historyCreate).toHaveBeenCalled();
  });
});
