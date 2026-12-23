import { afterEach, describe, expect, it, vi } from "vitest";
import { safeClientRedirectPath } from "@/lib/safe-redirect";
import { resolveAdminAccessCode } from "@/lib/resolve-admin-access-code";
import { getAdminAccessCode } from "@/lib/admin-config";
import { getClientIp } from "@/lib/permissions/rate-limit";

const ENV_KEYS = ["ADMIN_ACCESS_CODE", "VERCEL", "VERCEL_ENV", "TRUST_PROXY_HEADERS"] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else (process.env as Record<string, string | undefined>)[k] = saved[k];
  }
  vi.restoreAllMocks();
});

describe("safeClientRedirectPath", () => {
  it("keeps same-site paths", () => {
    expect(safeClientRedirectPath("/admin/accounting?tab=1#x", "/admin")).toBe("/admin/accounting?tab=1#x");
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\\/evil.example",
    "https://evil.example/admin",
    "javascript:alert(1)",
    "/admin\u0000",
    "/\tevil",
    "evil.example",
  ])("rejects %j", (raw) => {
    expect(safeClientRedirectPath(raw, "/admin")).toBe("/admin");
  });
});

describe("owner access code", () => {
  it("has no built-in default", () => {
    delete process.env.ADMIN_ACCESS_CODE;
    expect(getAdminAccessCode()).toBeNull();
  });

  it("stays closed in deployed environments when the code is missing or short", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    process.env.VERCEL_ENV = "preview";
    delete process.env.ADMIN_ACCESS_CODE;
    expect(resolveAdminAccessCode()).toBeUndefined();
    process.env.ADMIN_ACCESS_CODE = "short-code";
    expect(resolveAdminAccessCode()).toBeUndefined();
    process.env.ADMIN_ACCESS_CODE = "a-sufficiently-long-code";
    expect(resolveAdminAccessCode()).toBe("a-sufficiently-long-code");
  });
});

describe("getClientIp", () => {
  const req = () =>
    new Request("https://site.test/api", { headers: { "x-real-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.1" } });

  it("ignores forwarding headers unless a trusted proxy sets them", () => {
    delete process.env.VERCEL;
    delete process.env.TRUST_PROXY_HEADERS;
    expect(getClientIp(req())).toBe("untrusted-client");
  });

  it("uses forwarding headers on Vercel or when explicitly trusted", () => {
    process.env.TRUST_PROXY_HEADERS = "1";
    expect(getClientIp(req())).toBe("203.0.113.9");
    delete process.env.TRUST_PROXY_HEADERS;
    process.env.VERCEL = "1";
    expect(getClientIp(req())).toBe("203.0.113.9");
  });
});
