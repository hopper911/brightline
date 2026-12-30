import { describe, expect, it, vi } from "vitest";
import { assertProjectStatusPrerequisites } from "./service";
import { AppError } from "@/lib/shared/errors/app-error";
import { invoiceBalanceMath } from "@/lib/modules/finance/math";

describe("project Day 7 gates", () => {
  it("requires published gallery for CLIENT_REVIEWING", async () => {
    const db = {
      studioGallery: { findFirst: vi.fn().mockResolvedValue(null) },
      studioApproval: { findFirst: vi.fn() },
      studioDeliveryPackage: { findFirst: vi.fn() },
    };
    await expect(
      assertProjectStatusPrerequisites(db as never, "proj_1", "CLIENT_REVIEWING")
    ).rejects.toBeInstanceOf(AppError);
  });

  it("requires APPROVED approval for FINAL_APPROVED", async () => {
    const db = {
      studioGallery: {
        findFirst: vi.fn().mockResolvedValue({ id: "gal_1", revision: 2 }),
      },
      studioApproval: { findFirst: vi.fn().mockResolvedValue(null) },
      studioDeliveryPackage: { findFirst: vi.fn() },
    };
    await expect(
      assertProjectStatusPrerequisites(db as never, "proj_1", "FINAL_APPROVED")
    ).rejects.toBeInstanceOf(AppError);
  });

  it("requires published delivery for DELIVERED", async () => {
    const db = {
      studioGallery: { findFirst: vi.fn() },
      studioApproval: { findFirst: vi.fn() },
      studioDeliveryPackage: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    await expect(
      assertProjectStatusPrerequisites(db as never, "proj_1", "DELIVERED")
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe("finance money math", () => {
  it("computes balance with Decimal", () => {
    expect(invoiceBalanceMath({ total: "100.00", amountPaid: "40.50" })).toEqual({
      total: "100.00",
      amountPaid: "40.50",
      balanceRemaining: "59.50",
    });
  });
});
