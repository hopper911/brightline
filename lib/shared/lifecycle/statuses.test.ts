import { describe, expect, it } from "vitest";
import {
  APPROVAL_TRANSITIONS,
  ASSET_TRANSITIONS,
  LEAD_TRANSITIONS,
  PROJECT_TRANSITIONS,
  canTransition,
} from "./statuses";
import {
  assertLeadTransition,
  assertProjectTransition,
} from "./assert-transition";
import { AppError } from "@/lib/shared/errors/app-error";

describe("lifecycle transitions", () => {
  it("allows NEW → QUALIFIED for leads", () => {
    expect(canTransition(LEAD_TRANSITIONS, "NEW", "QUALIFIED")).toBe(true);
    expect(() => assertLeadTransition("NEW", "QUALIFIED")).not.toThrow();
  });

  it("rejects WON → NEW for leads", () => {
    expect(canTransition(LEAD_TRANSITIONS, "WON", "NEW")).toBe(false);
    expect(() => assertLeadTransition("WON", "NEW")).toThrow(AppError);
  });

  it("allows INQUIRY → PLANNED for projects", () => {
    expect(canTransition(PROJECT_TRANSITIONS, "INQUIRY", "PLANNED")).toBe(true);
    expect(() => assertProjectTransition("INQUIRY", "PLANNED")).not.toThrow();
  });

  it("rejects DELIVERED → INQUIRY for projects", () => {
    expect(canTransition(PROJECT_TRANSITIONS, "DELIVERED", "INQUIRY")).toBe(false);
    expect(() => assertProjectTransition("DELIVERED", "INQUIRY")).toThrow(AppError);
  });

  it("treats same-status as allowed", () => {
    expect(canTransition(PROJECT_TRANSITIONS, "SCHEDULED", "SCHEDULED")).toBe(true);
  });

  it("enforces asset and approval terminal rules", () => {
    expect(canTransition(ASSET_TRANSITIONS, "READY", "PROCESSING")).toBe(false);
    expect(canTransition(APPROVAL_TRANSITIONS, "APPROVED", "PENDING")).toBe(false);
    expect(canTransition(APPROVAL_TRANSITIONS, "CHANGES_REQUESTED", "PENDING")).toBe(
      true
    );
  });
});
