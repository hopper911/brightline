import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountingR2Config, expectedAccountingBucket } from "./accounting-r2";

const KEYS = [
  "VERCEL_ENV",
  "ACCOUNTING_R2_BUCKET",
  "ACCOUNTING_R2_ENDPOINT",
  "ACCOUNTING_R2_REGION",
  "ACCOUNTING_R2_ACCESS_KEY_ID",
  "ACCOUNTING_R2_SECRET_ACCESS_KEY",
  "ACCOUNTING_R2_PUBLIC_URL",
  "NEXT_PUBLIC_ACCOUNTING_R2_PUBLIC_URL",
  "R2_BUCKET",
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
] as const;

function setDev() {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("ACCOUNTING_R2_BUCKET", "brightline-accounting-private-dev");
  vi.stubEnv("ACCOUNTING_R2_ENDPOINT", "https://example.r2.cloudflarestorage.com");
  vi.stubEnv("ACCOUNTING_R2_ACCESS_KEY_ID", "synthetic-accounting-key");
  vi.stubEnv("ACCOUNTING_R2_SECRET_ACCESS_KEY", "synthetic-accounting-secret");
  vi.stubEnv("R2_BUCKET", "brightline-main");
  vi.stubEnv("R2_ACCESS_KEY_ID", "synthetic-photography-key");
}

describe("private accounting storage configuration", () => {
  beforeEach(() => {
    for (const key of KEYS) vi.stubEnv(key, "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("selects the bucket for the environment", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(expectedAccountingBucket()).toBe("brightline-accounting-private-prod");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(expectedAccountingBucket()).toBe("brightline-accounting-private-dev");
    vi.stubEnv("VERCEL_ENV", "");
    expect(expectedAccountingBucket()).toBe("brightline-accounting-private-dev");
  });

  it("accepts a dedicated development bucket with its own credentials", () => {
    setDev();
    expect(accountingR2Config()).toMatchObject({ bucket: "brightline-accounting-private-dev", region: "auto" });
  });

  it("refuses to run without dedicated credentials", () => {
    setDev();
    vi.stubEnv("ACCOUNTING_R2_SECRET_ACCESS_KEY", "");
    expect(() => accountingR2Config()).toThrow(/not configured/);
  });

  it("never falls back to the public photography bucket", () => {
    setDev();
    vi.stubEnv("ACCOUNTING_R2_BUCKET", "brightline-main");
    expect(() => accountingR2Config()).toThrow(/photography bucket/);
    vi.stubEnv("ACCOUNTING_R2_BUCKET", "custom-photo-bucket");
    vi.stubEnv("R2_BUCKET", "custom-photo-bucket");
    expect(() => accountingR2Config()).toThrow(/photography bucket/);
  });

  it("refuses the production bucket outside production and the development bucket in production", () => {
    setDev();
    vi.stubEnv("ACCOUNTING_R2_BUCKET", "brightline-accounting-private-prod");
    expect(() => accountingR2Config()).toThrow(/does not match/);
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ACCOUNTING_R2_BUCKET", "brightline-accounting-private-dev");
    expect(() => accountingR2Config()).toThrow(/does not match/);
  });

  it("refuses a public URL and shared photography credentials", () => {
    setDev();
    vi.stubEnv("ACCOUNTING_R2_PUBLIC_URL", "https://pub.example.r2.dev");
    expect(() => accountingR2Config()).toThrow(/public URL/);
    vi.stubEnv("ACCOUNTING_R2_PUBLIC_URL", "");
    vi.stubEnv("ACCOUNTING_R2_ACCESS_KEY_ID", "synthetic-photography-key");
    expect(() => accountingR2Config()).toThrow(/scoped to the private accounting bucket/);
  });
});
