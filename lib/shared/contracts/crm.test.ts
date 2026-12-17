import { describe, expect, it } from "vitest";
import { CreateLeadInputSchema } from "./crm";
import { MoneyDecimalSchema, EmailSchema } from "./common";

describe("shared contracts", () => {
  it("accepts valid lead input", () => {
    const parsed = CreateLeadInputSchema.safeParse({
      name: "Alex Example",
      email: "alex@example-architecture.test",
      message: "Need 25 architecture photos for a commercial property.",
      serviceCategory: "architecture_real_estate",
      correlationId: "00000000-0000-4000-8000-000000000001",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects invalid email", () => {
    expect(EmailSchema.safeParse("not-an-email").success).toBe(false);
    const parsed = CreateLeadInputSchema.safeParse({
      name: "Alex",
      email: "bad",
      message: "hi",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects invalid money", () => {
    expect(MoneyDecimalSchema.safeParse("2500.00").success).toBe(true);
    expect(MoneyDecimalSchema.safeParse("-1").success).toBe(false);
    expect(MoneyDecimalSchema.safeParse("12.345").success).toBe(false);
  });
});
