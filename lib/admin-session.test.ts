import { afterEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { readAdminSessionClaims, signAdminSessionToken, verifyAdminSessionToken } from "@/lib/admin-session";

const SECRET = "test-secret-at-least-32-characters!!";
const sid = () => randomBytes(32).toString("base64url");
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;

describe("admin session tokens", () => {
  const prev = {
    secret: process.env.ADMIN_SESSION_SECRET,
    code: process.env.ADMIN_ACCESS_CODE,
    vercelEnv: process.env.VERCEL_ENV,
  };

  afterEach(() => {
    process.env.ADMIN_SESSION_SECRET = prev.secret;
    process.env.ADMIN_ACCESS_CODE = prev.code;
    if (prev.vercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev.vercelEnv;
  });

  it("signs and verifies a v2 token carrying the session id", () => {
    process.env.ADMIN_SESSION_SECRET = SECRET;
    const id = sid();
    const token = signAdminSessionToken(id, inAnHour());
    expect(token).toMatch(/^v2\./);
    expect(readAdminSessionClaims(token)?.sid).toBe(id);
  });

  it("rejects legacy boolean and v1 cookie values", () => {
    process.env.ADMIN_SESSION_SECRET = SECRET;
    expect(verifyAdminSessionToken("true")).toBe(false);
    expect(verifyAdminSessionToken(`v1.${inAnHour()}.abc`)).toBe(false);
  });

  it("rejects tampered, re-signed-with-other-secret and expired tokens", () => {
    process.env.ADMIN_SESSION_SECRET = SECRET;
    const token = signAdminSessionToken(sid(), inAnHour())!;
    expect(verifyAdminSessionToken(`${token}x`)).toBe(false);
    expect(verifyAdminSessionToken(signAdminSessionToken(sid(), Math.floor(Date.now() / 1000) - 1))).toBe(false);
    process.env.ADMIN_SESSION_SECRET = "another-secret-at-least-32-characters";
    expect(verifyAdminSessionToken(token)).toBe(false);
  });

  it("rejects weak session ids", () => {
    process.env.ADMIN_SESSION_SECRET = SECRET;
    expect(signAdminSessionToken("short", inAnHour())).toBeNull();
  });

  it("requires a dedicated 32+ character secret in deployed environments", () => {
    process.env.VERCEL_ENV = "production";
    delete process.env.ADMIN_SESSION_SECRET;
    process.env.ADMIN_ACCESS_CODE = "not-enough-alone";
    expect(signAdminSessionToken(sid(), inAnHour())).toBeNull();
    process.env.ADMIN_SESSION_SECRET = "too-short";
    expect(signAdminSessionToken(sid(), inAnHour())).toBeNull();
  });
});
