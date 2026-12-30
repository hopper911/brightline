import { describe, expect, it, vi } from "vitest";
import { convertQualifiedLead } from "./convert";
import { AppError } from "@/lib/shared/errors/app-error";

vi.mock("@/lib/studio/studio-project-cms", () => ({
  ensureUniqueStudioSlug: vi.fn().mockResolvedValue("example-architecture-llc-studio-project"),
}));

describe("convertQualifiedLead", () => {
  it("rejects non-QUALIFIED leads at the service boundary", async () => {
    const db = {
      studioLead: {
        findUnique: vi.fn().mockResolvedValue({
          id: "lead_1",
          status: "NEW",
          convertedClientId: null,
          convertedProjectId: null,
          name: "Alex",
          email: "alex@example.com",
          company: "Example Architecture LLC",
          phone: null,
          serviceType: "architecture_real_estate",
          message: "Commercial architecture photography",
        }),
      },
      $transaction: vi.fn(),
    };

    await expect(
      convertQualifiedLead(db as never, { role: "administrator" }, { leadId: "lead_1" })
    ).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects unauthorized client actors", async () => {
    const db = {
      studioLead: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    await expect(
      convertQualifiedLead(
        db as never,
        { role: "client", galleryId: "g1" },
        { leadId: "lead_1" }
      )
    ).rejects.toBeInstanceOf(AppError);
    expect(db.studioLead.findUnique).not.toHaveBeenCalled();
  });

  it("returns existing conversion idempotently", async () => {
    const db = {
      studioLead: {
        findUnique: vi.fn().mockResolvedValue({
          id: "lead_1",
          status: "WON",
          convertedClientId: "client_1",
          convertedProjectId: "proj_1",
        }),
      },
      $transaction: vi.fn(),
    };

    const result = await convertQualifiedLead(
      db as never,
      { role: "administrator", subjectId: "admin" },
      { leadId: "lead_1" }
    );
    expect(result).toEqual({
      convertedClientId: "client_1",
      convertedProjectId: "proj_1",
      leadId: "lead_1",
      leadStatus: "WON",
      created: false,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("converts QUALIFIED lead to WON with client + project", async () => {
    const lead = {
      id: "lead_1",
      status: "QUALIFIED",
      convertedClientId: null,
      convertedProjectId: null,
      name: "Alex Morgan",
      email: "alex@example.com",
      company: "Example Architecture LLC",
      phone: null,
      serviceType: "architecture_real_estate",
      message: "Commercial architecture photography — 25 edited photographs",
    };

    const notifCreate = vi.fn().mockResolvedValue({});
    const db = {
      studioLead: {
        findUnique: vi.fn().mockResolvedValue(lead),
      },
      studioNotification: { create: notifCreate },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          studioClient: {
            findUnique: vi.fn(),
            create: vi.fn().mockResolvedValue({
              id: "client_1",
              companyName: "Example Architecture LLC",
            }),
          },
          studioProject: {
            findUnique: vi.fn(),
            create: vi.fn().mockResolvedValue({
              id: "proj_1",
              title: "Example Architecture LLC — Studio Project",
            }),
          },
          studioProjectStageHistory: {
            create: vi.fn().mockResolvedValue({}),
          },
          studioTask: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockResolvedValue({ id: "task_1" }),
          },
          studioScheduleEvent: {
            create: vi.fn().mockResolvedValue({ id: "evt_1" }),
          },
          studioLead: {
            update: vi.fn().mockResolvedValue({
              ...lead,
              status: "WON",
              convertedClientId: "client_1",
              convertedProjectId: "proj_1",
            }),
          },
          studioNotification: { create: notifCreate },
          domainOutbox: {
            create: vi.fn().mockResolvedValue({ id: "outbox_1" }),
            findUnique: vi.fn().mockResolvedValue(null),
          },
        };
        return fn(tx);
      }),
    };

    const result = await convertQualifiedLead(
      db as never,
      { role: "administrator", subjectId: "admin" },
      { leadId: "lead_1", correlationId: "corr-so-001" }
    );

    expect(result.created).toBe(true);
    expect(result.leadStatus).toBe("WON");
    expect(result.convertedClientId).toBe("client_1");
    expect(result.convertedProjectId).toBe("proj_1");
    expect(notifCreate).toHaveBeenCalled();
  });

  it("creates schedule event when productionDate is provided", async () => {
    const lead = {
      id: "lead_2",
      status: "QUALIFIED",
      convertedClientId: null,
      convertedProjectId: null,
      name: "Jordan Lee",
      email: "jordan@example.com",
      company: "Campaign Co",
      phone: null,
      serviceType: "campaign_advertising",
      message: "Product campaign",
    };
    const scheduleCreate = vi.fn().mockResolvedValue({ id: "evt_1" });
    const taskCreate = vi.fn().mockResolvedValue({ id: "task_1" });
    const notifCreate = vi.fn().mockResolvedValue({});

    const db = {
      studioLead: { findUnique: vi.fn().mockResolvedValue(lead) },
      studioNotification: { create: notifCreate },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          studioClient: {
            findUnique: vi.fn(),
            create: vi.fn().mockResolvedValue({
              id: "client_2",
              companyName: "Campaign Co",
            }),
          },
          studioProject: {
            findUnique: vi.fn(),
            create: vi.fn().mockResolvedValue({
              id: "proj_2",
              title: "Campaign Co — Studio Project",
            }),
          },
          studioProjectStageHistory: { create: vi.fn().mockResolvedValue({}) },
          studioTask: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: taskCreate,
          },
          studioScheduleEvent: { create: scheduleCreate },
          studioLead: {
            update: vi.fn().mockResolvedValue({
              ...lead,
              status: "WON",
              convertedClientId: "client_2",
              convertedProjectId: "proj_2",
            }),
          },
          studioNotification: { create: notifCreate },
          domainOutbox: {
            create: vi.fn().mockResolvedValue({ id: "outbox_2" }),
            findUnique: vi.fn().mockResolvedValue(null),
          },
        };
        return fn(tx);
      }),
    };

    await convertQualifiedLead(
      db as never,
      { role: "administrator", subjectId: "admin" },
      {
        leadId: "lead_2",
        productionDate: "2026-07-15",
        workflowTemplate: "campaign_advertising",
      }
    );

    expect(scheduleCreate).toHaveBeenCalled();
    expect(scheduleCreate.mock.calls[0][0].data.kind).toBe("SHOOT");
    expect(taskCreate).toHaveBeenCalledTimes(10);
  });
});
