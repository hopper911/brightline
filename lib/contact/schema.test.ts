import { describe, expect, it } from "vitest";
import { contactSchema } from "./schema";

describe("contactSchema", () => {
  it("accepts a valid inquiry", () => {
    const parsed = contactSchema.safeParse({
      name: "Alex Morgan",
      email: "alex@example.com",
      message: "Commercial architecture photography for Example Architecture LLC.",
      company: "Example Architecture LLC",
      projectType: "architecture",
      budget: "2500",
      location: "Jersey City, NJ",
      timeline: "Q2 2026",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects missing required fields", () => {
    const parsed = contactSchema.safeParse({
      name: "",
      email: "not-an-email",
      message: "hi",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects invalid email", () => {
    const parsed = contactSchema.safeParse({
      name: "Alex Morgan",
      email: "alex-at-example",
      message: "Need architecture photography for a commercial building.",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects excessively long messages", () => {
    const parsed = contactSchema.safeParse({
      name: "Alex Morgan",
      email: "alex@example.com",
      message: "x".repeat(2001),
    });
    expect(parsed.success).toBe(false);
  });

  it("strips unexpected fields via zod object default", () => {
    const parsed = contactSchema.safeParse({
      name: "Alex Morgan",
      email: "alex@example.com",
      message: "Commercial shoot request with deliverables listed.",
      unexpectedAdminFlag: true,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(
        (parsed.data as Record<string, unknown>).unexpectedAdminFlag
      ).toBeUndefined();
    }
  });
});
