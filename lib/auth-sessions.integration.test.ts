import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
}));

function loadDevelopmentEnv() {
  const text = readFileSync(path.resolve(process.cwd(), ".env.development.local"), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (match) process.env[match[1]] = match[2];
  }
}
loadDevelopmentEnv();
if (process.env.BUSINESS_ACCOUNTING_TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.BUSINESS_ACCOUNTING_TEST_DATABASE_URL;
}
process.env.TRUST_PROXY_HEADERS = "1";
delete process.env.ADMIN_MFA_ENFORCED;

const target = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(target.hostname) || target.pathname !== "/brightline_business_accounting_dev") {
  throw new Error("Session tests only run against the isolated local database brightline_business_accounting_dev.");
}

const { prisma } = await import("@/lib/prisma");
const store = await import("@/lib/admin-session-store");
const adminSession = await import("@/lib/admin-session");
const adminAuth = await import("@/lib/admin-auth");
const mfa = await import("@/lib/admin-mfa");
const totp = await import("@/lib/business-accounting/totp");
const jwt = await import("@/lib/accountant/jwt");
const accountantStore = await import("@/lib/accountant/session-store");
const accountantAuth = await import("@/lib/accountant/auth");
const accountantAccess = await import("@/lib/business-accounting/accountant-access");
const { POST: adminLogin } = await import("@/app/api/admin/login/route");
const { POST: adminLogout } = await import("@/app/api/admin/logout/route");
const { POST: accountantLogout } = await import("@/app/api/accountant/logout/route");

const RUN = `auths-${randomUUID().slice(0, 8)}`;
const accountantIds: string[] = [];
const issuedTokens: string[] = [];
let ipCounter = 0;

function sessionRowId(token: string): string {
  return createHash("sha256").update(`admin-session:${adminSession.readAdminSessionClaims(token)!.sid}`).digest("hex");
}

async function issue(): Promise<string> {
  const token = (await store.issueAdminSession())!;
  issuedTokens.push(token);
  return token;
}

function req(url: string, init: { cookie?: string; body?: unknown } = {}) {
  ipCounter += 1;
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-real-ip": `198.51.100.${ipCounter}-${RUN}`,
      ...(init.cookie ? { cookie: init.cookie } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

function cookieFrom(res: Response): string | null {
  const m = /admin_access=([^;]*)/.exec(res.headers.get("set-cookie") ?? "");
  if (!m || !m[1]) return null;
  issuedTokens.push(m[1]);
  return m[1];
}

async function login(body: Record<string, unknown>, cookie?: string) {
  const res = await adminLogin(req("/api/admin/login", { body, cookie }));
  cookieFrom(res.clone());
  return res;
}

async function makeAccountant() {
  const row = await prisma.accountantAccess.create({
    data: {
      email: `${RUN}-${randomUUID().slice(0, 6)}@example.invalid`,
      passwordHash: "x",
      isActive: true,
      permissions: { create: { canViewTransactions: true } },
    },
  });
  accountantIds.push(row.id);
  const sid = await accountantStore.createAccountantSession(row.id);
  const token = await jwt.signAccountantSessionToken(row.id, row.sessionVersion, sid);
  return { id: row.id, sid, cookie: `accountant_session=${token}` };
}

const anonymousAccountantRequest = (cookie: string) =>
  new Request("http://localhost/api/accountant/transactions", { headers: { cookie } });

beforeAll(async () => {
  await prisma.adminMfaFactor.deleteMany({});
});

afterAll(async () => {
  await prisma.adminMfaFactor.deleteMany({});
  await prisma.adminSession.deleteMany({ where: { id: { in: issuedTokens.map(sessionRowId) } } });
  await prisma.accountantSession.deleteMany({ where: { accountantAccessId: { in: accountantIds } } });
  await prisma.accountantAccess.deleteMany({ where: { id: { in: accountantIds } } });
  await prisma.rateLimitBucket.deleteMany({ where: { key: { contains: RUN } } }).catch(() => undefined);
  await prisma.$disconnect();
});

describe("owner login and server-side sessions", () => {
  beforeEach(() => {
    delete process.env.ADMIN_MFA_ENFORCED;
  });

  it("issues a fresh server-side session and never reuses a pre-set cookie (fixation)", async () => {
    const attacker = await issue();
    const res = await login({ code: process.env.ADMIN_ACCESS_CODE }, `admin_access=${attacker}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const issued = cookieFrom(res);
    expect(issued).toBeTruthy();
    expect(issued).not.toBe(attacker);
    expect(await store.validateAdminSessionToken(issued)).toBe(true);
  });

  it("rejects wrong codes with a generic error", async () => {
    const res = await login({ code: "definitely-not-the-code" });
    expect(res.status).toBe(401);
    expect(cookieFrom(res)).toBeNull();
  });

  it("does not reveal configuration when login is not configured", async () => {
    const prev = process.env.ADMIN_ACCESS_CODE;
    const prevVercel = process.env.VERCEL_ENV;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    delete process.env.ADMIN_ACCESS_CODE;
    process.env.VERCEL_ENV = "preview";
    try {
      const res = await login({ code: "anything" });
      const body = (await res.json()) as { error: string };
      expect(res.status).toBe(503);
      expect(body.error).not.toMatch(/ADMIN_|env|secret/i);
    } finally {
      process.env.ADMIN_ACCESS_CODE = prev;
      if (prevVercel === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevVercel;
    }
  });

  it("logout revokes the session server-side, so a copied cookie stops working", async () => {
    const token = (await issue());
    const cookie = `admin_access=${token}`;
    expect(await adminAuth.hasAdminAccessFromRequest(req("/x", { cookie }))).toBe(true);
    const res = await adminLogout(req("/api/admin/logout", { cookie }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toMatch(/admin_access=;/);
    expect(adminSession.verifyAdminSessionToken(token)).toBe(true);
    expect(await adminAuth.hasAdminAccessFromRequest(req("/x", { cookie }))).toBe(false);
  });

  it("expires idle sessions and supports revoking all other sessions", async () => {
    const idle = (await issue());
    const id = sessionRowId(idle);
    await prisma.adminSession.update({
      where: { id },
      data: { lastSeenAt: new Date(Date.now() - (store.ADMIN_SESSION_IDLE_SEC + 60) * 1000) },
    });
    expect(await store.validateAdminSessionToken(idle)).toBe(false);
    expect((await prisma.adminSession.findUnique({ where: { id } }))?.revokedReason).toBe("idle");

    // Revoking every session for real would sign out the other suites running in parallel,
    // so assert the exact revocation query instead.
    const keep = (await issue());
    const keepId = sessionRowId(keep);
    const spy = vi.spyOn(prisma.adminSession, "updateMany").mockResolvedValueOnce({ count: 2 });
    expect(await store.revokeAllAdminSessions("test", keep)).toBe(2);
    expect(spy).toHaveBeenCalledWith({
      where: { revokedAt: null, id: { not: keepId } },
      data: { revokedAt: expect.any(Date), revokedReason: "test" },
    });
    spy.mockRestore();
  });

  it("rejects a validly signed token with no server-side session", async () => {
    const forged = adminSession.signAdminSessionToken(randomBytes(32).toString("base64url"), Math.floor(Date.now() / 1000) + 600);
    expect(adminSession.verifyAdminSessionToken(forged)).toBe(true);
    expect(await store.validateAdminSessionToken(forged)).toBe(false);
  });
});

describe("owner MFA (implemented, not enforced by default)", () => {
  let secret = "";
  let recovery: string[] = [];

  it("enrolls with a current code and returns single-use recovery codes", async () => {
    const started = await mfa.beginAdminMfaEnrollment();
    secret = started.secret;
    expect(started.uri).toMatch(/^otpauth:\/\/totp\//);
    await expect(mfa.confirmAdminMfaEnrollment("000000")).rejects.toThrow();
    recovery = await mfa.confirmAdminMfaEnrollment(totp.totpCode(secret));
    expect(recovery).toHaveLength(mfa.RECOVERY_CODE_COUNT);
    const row = await prisma.adminMfaFactor.findFirstOrThrow({});
    expect(row.secretEncrypted).not.toContain(secret);
    expect(JSON.stringify(row.recoveryCodeHashes)).not.toContain(recovery[0]);
  });

  it("does not require a second factor while enforcement is off", async () => {
    expect(mfa.adminMfaEnforced()).toBe(false);
    const res = await login({ code: process.env.ADMIN_ACCESS_CODE });
    expect(res.status).toBe(200);
  });

  it("requires a second factor when enforced, rejects replay, and consumes recovery codes once", async () => {
    process.env.ADMIN_MFA_ENFORCED = "1";
    try {
      const missing = await login({ code: process.env.ADMIN_ACCESS_CODE });
      expect(missing.status).toBe(401);
      expect(((await missing.json()) as { mfaRequired?: boolean }).mfaRequired).toBe(true);

      const next = totp.totpCode(secret, Date.now(), 1);
      const ok = await login({ code: process.env.ADMIN_ACCESS_CODE, otp: next });
      expect(ok.status).toBe(200);
      const session = await prisma.adminSession.findUniqueOrThrow({ where: { id: sessionRowId(cookieFrom(ok)!) } });
      expect(session.mfaVerified).toBe(true);

      const replay = await login({ code: process.env.ADMIN_ACCESS_CODE, otp: next });
      expect(replay.status).toBe(401);

      expect(await mfa.verifyAdminSecondFactor(recovery[0]!.toLowerCase())).toBe(true);
      expect(await mfa.verifyAdminSecondFactor(recovery[0]!)).toBe(false);
      expect((await mfa.getAdminMfaStatus()).recoveryCodesRemaining).toBe(mfa.RECOVERY_CODE_COUNT - 1);
    } finally {
      delete process.env.ADMIN_MFA_ENFORCED;
    }
  });

  it("disabling requires a valid second factor", async () => {
    await expect(mfa.disableAdminMfa("000000")).rejects.toThrow();
    await mfa.disableAdminMfa(recovery[1]!);
    expect((await mfa.getAdminMfaStatus()).enrolled).toBe(false);
  });
});

describe("accountant server-side sessions", () => {
  it("logout revokes the session so a copied cookie stops working", async () => {
    const a = await makeAccountant();
    expect((await accountantAuth.getAccountantPortalContextFromRequest(anonymousAccountantRequest(a.cookie)))?.kind).toBe("accountant");
    const res = await accountantLogout(req("/api/accountant/logout", { cookie: a.cookie }));
    expect(res.status).toBe(200);
    expect(await accountantAuth.getAccountantPortalContextFromRequest(anonymousAccountantRequest(a.cookie))).toBeNull();
  });

  it("rejects tokens without a server-side session id and sessions of another account", async () => {
    const a = await makeAccountant();
    const b = await makeAccountant();
    const { SignJWT } = await import("jose");
    const key = new TextEncoder().encode(process.env.ACCOUNTANT_SESSION_SECRET!.trim());
    const legacy = await new SignJWT({ sv: 0 }).setSubject(a.id).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(key);
    expect(await accountantAuth.getAccountantPortalContextFromRequest(anonymousAccountantRequest(`accountant_session=${legacy}`))).toBeNull();
    const crossed = await jwt.signAccountantSessionToken(a.id, 0, b.sid);
    expect(await accountantAuth.getAccountantPortalContextFromRequest(anonymousAccountantRequest(`accountant_session=${crossed}`))).toBeNull();
  });

  it("owner session revocation and access revocation end every session row", async () => {
    const a = await makeAccountant();
    await accountantAccess.revokeAccountantSessions(a.id);
    expect(await accountantStore.accountantSessionIsLive(a.sid, a.id)).toBe(false);
    const b = await makeAccountant();
    await accountantAccess.revokeAccountantAccess(b.id);
    expect(await accountantStore.accountantSessionIsLive(b.sid, b.id)).toBe(false);
  });

  it("idle accountant sessions are revoked", async () => {
    const a = await makeAccountant();
    await prisma.accountantSession.update({
      where: { id: accountantStore.accountantSessionKey(a.sid) },
      data: { lastSeenAt: new Date(Date.now() - (accountantStore.ACCOUNTANT_SESSION_IDLE_SEC + 60) * 1000) },
    });
    expect(await accountantStore.accountantSessionIsLive(a.sid, a.id)).toBe(false);
  });
});
