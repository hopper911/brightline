import { describe, expect, it, vi } from "vitest";
import {
  createLead,
  createLeadFromPublicInquiry,
  isFollowUpOverdue,
  updateLeadStatus,
} from "./service";
import { AppError } from "@/lib/shared/errors/app-error";
import { mapProjectTypeToService } from "./service-category";

describe("CrmService.createLead", () => {
  it("creates a StudioLead for staff", async () => {
    const create = vi.fn().mockResolvedValue({ id: "lead_1", status: "NEW" });
    const findUnique = vi.fn();
    const findFirst = vi.fn();
    const db = { studioLead: { create, findUnique, findFirst } };
    const result = await createLead(
      db as never,
      { role: "studio_operator" },
      {
        name: "Example Architecture LLC",
        email: "ops@example-architecture.test",
        message: "Commercial architecture photography, 25 images, $2500.",
        serviceCategory: "architecture_real_estate",
        correlationId: "00000000-0000-4000-8000-000000000099",
      }
    );
    expect(result).toEqual({ leadId: "lead_1", status: "NEW", created: true });
    expect(create).toHaveBeenCalledOnce();
  });

  it("rejects client actors", async () => {
    const db = {
      studioLead: { create: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
    };
    await expect(
      createLead(
        db as never,
        { role: "client", galleryId: "g1" },
        {
          name: "X",
          email: "x@test.com",
          message: "hi there",
        }
      )
    ).rejects.toBeInstanceOf(AppError);
  });

  it("returns existing lead for duplicate idempotency key", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: "lead_existing",
      status: "NEW",
      email: "alex@example.com",
      name: "Alex Morgan",
      message: "Commercial architecture photography",
    });
    const create = vi.fn();
    const db = {
      studioLead: { create, findUnique, findFirst: vi.fn() },
    };
    const result = await createLead(
      db as never,
      { role: "automation" },
      {
        name: "Alex Morgan",
        email: "alex@example.com",
        message: "Commercial architecture photography",
        inquirySource: "website_contact",
        idempotencyKey: "so-001-attempt-1",
      }
    );
    expect(result).toEqual({
      leadId: "lead_existing",
      status: "NEW",
      created: false,
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects conflicting payload for the same idempotency key", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: "lead_existing",
      status: "NEW",
      email: "alex@example.com",
      name: "Alex Morgan",
      message: "Original message",
    });
    const db = {
      studioLead: { create: vi.fn(), findUnique, findFirst: vi.fn() },
    };
    await expect(
      createLead(
        db as never,
        { role: "automation" },
        {
          name: "Different Person",
          email: "other@example.com",
          message: "Totally different inquiry",
          idempotencyKey: "so-001-attempt-1",
        }
      )
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("createLeadFromPublicInquiry", () => {
  it("persists StudioLead and records activity", async () => {
    const create = vi.fn().mockResolvedValue({ id: "lead_pub", status: "NEW" });
    const findUnique = vi.fn().mockResolvedValue(null);
    const findFirst = vi.fn().mockResolvedValue(null);
    const update = vi.fn().mockResolvedValue({});
    const notifCreate = vi.fn().mockResolvedValue({});
    const outboxCreate = vi.fn().mockResolvedValue({ id: "evt_1" });
    const db = {
      studioLead: { create, findUnique, findFirst, update },
      studioNotification: { create: notifCreate },
      domainOutbox: {
        create: outboxCreate,
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };

    const result = await createLeadFromPublicInquiry(db as never, {
      name: "Alex Morgan",
      email: "Alex@Example.com",
      message: "Commercial architecture photography — 25 edited photographs",
      company: "Example Architecture LLC",
      projectType: "architecture",
      budget: "USD 2500",
      location: "Jersey City, NJ",
      timeline: "Q2",
      idempotencyKey: "so-001-crm",
      correlationId: "corr-so-001",
    });

    expect(result.created).toBe(true);
    expect(result.leadId).toBe("lead_pub");
    expect(create).toHaveBeenCalled();
    const createData = create.mock.calls[0][0].data;
    expect(createData.inquirySource).toBe("website_contact");
    expect(createData.idempotencyKey).toBe("so-001-crm");
    expect(update).toHaveBeenCalled();
    expect(notifCreate).toHaveBeenCalled();
    expect(outboxCreate).toHaveBeenCalled();
  });
});

describe("updateLeadStatus", () => {
  it("allows NEW → REVIEWED and records activity", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: "lead_1",
      status: "NEW",
      notes: null,
    });
    const update = vi.fn().mockResolvedValue({
      id: "lead_1",
      status: "REVIEWED",
      notes: null,
    });
    const notifCreate = vi.fn().mockResolvedValue({});
    const db = {
      studioLead: { findUnique, update },
      studioNotification: { create: notifCreate },
    };

    const lead = await updateLeadStatus(db as never, { role: "administrator" }, {
      leadId: "lead_1",
      to: "REVIEWED",
    });
    expect(lead.status).toBe("REVIEWED");
    expect(notifCreate).toHaveBeenCalled();
  });

  it("rejects illegal WON → NEW", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: "lead_1",
      status: "WON",
      notes: null,
    });
    const db = {
      studioLead: { findUnique, update: vi.fn() },
      studioNotification: { create: vi.fn() },
    };
    await expect(
      updateLeadStatus(db as never, { role: "administrator" }, {
        leadId: "lead_1",
        to: "NEW",
      })
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe("isFollowUpOverdue", () => {
  it("detects overdue follow-ups", () => {
    const now = new Date("2026-06-15T12:00:00Z");
    expect(isFollowUpOverdue(new Date("2026-06-14T12:00:00Z"), now)).toBe(true);
    expect(isFollowUpOverdue(new Date("2026-06-16T12:00:00Z"), now)).toBe(false);
    expect(isFollowUpOverdue(null, now)).toBe(false);
  });
});

describe("mapProjectTypeToService", () => {
  it("maps photography categories", () => {
    expect(mapProjectTypeToService("architecture")).toBe("architecture_real_estate");
    expect(mapProjectTypeToService("advertising")).toBe("campaign_advertising");
    expect(mapProjectTypeToService("corporate")).toBe("corporate_executive");
    expect(mapProjectTypeToService("employment")).toBe("other");
  });
});
