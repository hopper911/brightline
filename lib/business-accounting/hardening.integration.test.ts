import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The login route links platform identity through a module marked server-only.
vi.mock("server-only", () => ({}));
// Direct route-handler calls run outside a Next.js request scope. These handlers
// fall back to cookie and header stores, which are empty for anonymous callers.
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
}));

function loadDevelopmentEnv() {
  const file = path.resolve(process.cwd(), ".env.development.local");
  const text = readFileSync(file, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (match) process.env[match[1]] = match[2];
  }
}
loadDevelopmentEnv();
// Tests use x-real-ip to give each scenario its own rate-limit bucket.
process.env.TRUST_PROXY_HEADERS = "1";
// Optional least-privilege runtime role rehearsal. The local-only guard below still applies.
if (process.env.BUSINESS_ACCOUNTING_TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.BUSINESS_ACCOUNTING_TEST_DATABASE_URL;
}

const target = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(target.hostname) || target.pathname !== "/brightline_business_accounting_dev") {
  throw new Error("Hardening tests only run against the isolated local database brightline_business_accounting_dev.");
}
process.env.BUSINESS_ACCOUNTING_LOCAL_STORAGE = "1";
process.env.CLAMSCAN_PATH = process.env.CLAMSCAN_PATH || "/opt/homebrew/bin/clamscan";
process.env.CLAMAV_DATABASE_DIR = process.env.CLAMAV_DATABASE_DIR || "/tmp/ba-release/clamdb";
process.env.CLAMDSCAN_PATH = process.env.CLAMDSCAN_PATH || "/opt/homebrew/bin/clamdscan";
process.env.CLAMD_CONFIG = process.env.CLAMD_CONFIG || "/tmp/ba-release/clamd.conf";

const { prisma } = await import("@/lib/prisma");
const entities = await import("./entities");
const documents = await import("./documents");
const transactions = await import("./transactions");
const imports = await import("./imports");
const access = await import("./access");
const accountantAccess = await import("./accountant-access");
const exportPackage = await import("./export-package");
const storage = await import("./storage");
const csv = await import("./csv");
const totp = await import("./totp");
const money = await import("./money");
const validation = await import("./file-validation");
const auth = await import("@/lib/accountant/auth");
const jwt = await import("@/lib/accountant/jwt");
const { createAccountantSession } = await import("@/lib/accountant/session-store");
const legacyCsv = await import("@/lib/accountant/csv");
const { issueAdminSession } = await import("@/lib/admin-session-store");
const ownerCookie = `admin_access=${await issueAdminSession()}`;
const { POST: login } = await import("@/app/api/accountant/login/route");
const { GET: accountantDocumentDownload } = await import("@/app/api/accountant/business-documents/[id]/download/route");
const { GET: ownerDocumentDownload } = await import("@/app/api/admin/accounting/documents/[id]/download/route");
const { GET: accountantPackageDownload } = await import("@/app/api/accountant/business-exports/[id]/route");
const { GET: ownerPackageDownload } = await import("@/app/api/admin/accounting/exports/[id]/route");
const { GET: legacyDownload } = await import("@/app/api/accountant/download/route");
const { GET: importSource } = await import("@/app/api/admin/accounting/imports/[id]/source/route");
const { GET: payments } = await import("@/app/api/accountant/payments/route");
const { GET: invoices } = await import("@/app/api/accountant/invoices/route");
const { GET: expenses } = await import("@/app/api/accountant/expenses/route");
const { GET: transactionsApi } = await import("@/app/api/accountant/transactions/route");
const { GET: documentsApi } = await import("@/app/api/accountant/documents/route");
const { GET: receiptsApi } = await import("@/app/api/accountant/receipts/route");
const { GET: exportInvoices } = await import("@/app/api/accountant/export/invoices/route");
const { GET: exportPayments } = await import("@/app/api/accountant/export/payments/route");
const { GET: exportExpenses } = await import("@/app/api/accountant/export/expenses/route");
const { GET: exportTransactions } = await import("@/app/api/accountant/export/transactions/route");
const { GET: notesGet, POST: notesPost } = await import("@/app/api/accountant/notes/route");
const { POST: accountantAccessAdmin } = await import("@/app/api/admin/accountant-access/route");
const { POST: receiptUploadUrl } = await import("@/app/api/accountant/receipts/upload-url/route");
const { POST: receiptFinalize } = await import("@/app/api/accountant/receipts/finalize/route");

const RUN = `bahard-${randomUUID().slice(0, 8)}`;
const PDF = Buffer.from("%PDF-1.4\n% synthetic hardening document\n%%EOF\n");
const PASSWORD = "synthetic-password-123";

const created = {
  entityIds: [] as string[],
  brandIds: [] as string[],
  accountantIds: [] as string[],
  invitationEmails: [] as string[],
  accountIds: [] as string[],
  rateLimitKeys: [] as string[],
};

let entityA = "";
let entityB = "";
let brandA = "";
let brandB = "";

const ownerScope: import("./access").AccountantScope = {
  kind: "owner",
  accountantId: null,
  unrestricted: true,
  entityIds: [],
  brandIds: [],
  includeUnassigned: true,
  hasGrants: false,
};

async function makeAccountant(label: string, permissions: Partial<Record<string, boolean>> = {}) {
  const email = `${RUN}-${label}@example.test`;
  const row = await prisma.accountantAccess.create({
    data: {
      email,
      passwordHash: await auth.hashAccountantPassword(PASSWORD),
      permissions: {
        create: {
          canViewInvoices: true,
          canViewPayments: true,
          canViewExpenses: true,
          canViewTransactions: true,
          canExportReports: true,
          canDownloadDocuments: true,
          canAddAccountingNotes: false,
          ...permissions,
        },
      },
    },
  });
  created.accountantIds.push(row.id);
  const token = await jwt.signAccountantSessionToken(row.id, row.sessionVersion, await createAccountantSession(row.id));
  return { id: row.id, email, cookie: `accountant_session=${token}` };
}

async function release(id: string) {
  return prisma.businessDocument.update({ where: { id }, data: { storageStatus: "AVAILABLE", quarantineReason: null } });
}

async function upload(title: string, extra: Record<string, unknown> = {}) {
  return documents.uploadBusinessDocument({
    title: `${RUN} ${title}`,
    category: "ACCOUNTING",
    fileName: `${title.replace(/\W+/g, "-")}.pdf`,
    contentType: "application/pdf",
    bytes: PDF,
    ...extra,
  });
}

function loginRequest(body: Record<string, unknown>, ip: string) {
  return new Request("http://localhost/api/accountant/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": ip },
    body: JSON.stringify(body),
  });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeAll(async () => {
  const a = await entities.createLegalEntity({ proposedName: `${RUN} Entity A`, formationJurisdiction: "New Jersey" });
  const b = await entities.createLegalEntity({ proposedName: `${RUN} Entity B`, formationJurisdiction: "New York" });
  entityA = a.id;
  entityB = b.id;
  created.entityIds.push(a.id, b.id);
  const ba = await entities.createBrand({ name: `${RUN} Brand A` });
  const bb = await entities.createBrand({ name: `${RUN} Brand B` });
  brandA = ba.id;
  brandB = bb.id;
  created.brandIds.push(ba.id, bb.id);
});

afterAll(async () => {
  await prisma.accountingExportPackage.deleteMany({
    where: { OR: [{ legalEntityId: { in: created.entityIds } }, { brandId: { in: created.brandIds } }, { generatedByAccountantId: { in: created.accountantIds } }] },
  });
  await prisma.businessDocument.deleteMany({
    where: { OR: [{ legalEntityId: { in: created.entityIds } }, { brandId: { in: created.brandIds } }, { title: { startsWith: RUN } }] },
  });
  await prisma.accountingTransaction.deleteMany({
    where: { OR: [{ legalEntityId: { in: created.entityIds } }, { brandId: { in: created.brandIds } }, { counterparty: { startsWith: RUN } }] },
  });
  await prisma.transactionImportBatch.deleteMany({ where: { fileName: { startsWith: RUN } } });
  await prisma.financialAccount.deleteMany({ where: { id: { in: created.accountIds } } });
  await prisma.accountantRequest.deleteMany({ where: { OR: [{ legalEntityId: { in: created.entityIds } }, { title: { startsWith: RUN } }] } });
  await prisma.accountantInvitation.deleteMany({ where: { email: { startsWith: RUN } } });
  await prisma.accountantEntityGrant.deleteMany({ where: { accountantAccessId: { in: created.accountantIds } } });
  await prisma.accountantPermission.deleteMany({ where: { accountantAccessId: { in: created.accountantIds } } });
  await prisma.accountantAuditLog.deleteMany({ where: { actorAccountantId: { in: created.accountantIds } } });
  await prisma.accountantAccess.deleteMany({ where: { OR: [{ id: { in: created.accountantIds } }, { email: { startsWith: RUN } }] } });
  await prisma.businessBrandAssignment.deleteMany({ where: { brandId: { in: created.brandIds } } });
  await prisma.businessBrand.deleteMany({ where: { id: { in: created.brandIds } } });
  await prisma.formationChecklistItem.deleteMany({ where: { legalEntityId: { in: created.entityIds } } });
  await prisma.businessProfileChange.deleteMany({ where: { legalEntityId: { in: created.entityIds } } });
  await prisma.legalEntity.deleteMany({ where: { id: { in: created.entityIds } } });
  if (created.rateLimitKeys.length) await prisma.rateLimitBucket.deleteMany({ where: { key: { in: created.rateLimitKeys } } });
  await prisma.$disconnect();
});

describe("Document security and quarantine", () => {
  it("holds validated uploads in quarantine and stores them outside public/", async () => {
    const doc = await upload("quarantine upload", { legalEntityId: entityA });
    expect(doc.storageStatus).toBe("AVAILABLE");
    expect(doc.quarantineReason).toBeNull();
    expect(doc.storageKey).toMatch(/^accounting\/business-documents\/quarantine\//);
    expect(existsSync(path.join(process.cwd(), "public", doc.storageKey))).toBe(false);
    expect(existsSync(path.join(process.cwd(), ".business-accounting-storage", doc.storageKey))).toBe(true);
    expect(() => storage.assertBusinessStorageKey("public/accounting/business-documents/file.pdf")).toThrow();
    expect(() => storage.assertBusinessStorageKey("accounting/business-documents/../../.env")).toThrow();
  });

  it("keeps quarantined documents away from accountants and export packages", async () => {
    const accountant = await makeAccountant("quarantine-reader");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const doc = await upload("quarantined visibility", { legalEntityId: entityA });
    await prisma.businessDocument.update({
      where: { id: doc.id },
      data: { storageStatus: "QUARANTINED", quarantineReason: documents.SCAN_UNAVAILABLE_REASON },
    });

    const denied = await accountantDocumentDownload(
      new Request(`http://localhost/api/accountant/business-documents/${doc.id}/download`, { headers: { cookie: accountant.cookie } }),
      params(doc.id)
    );
    expect(denied.status).toBe(404);
    const ownerQuarantined = await ownerDocumentDownload(
      new Request(`http://localhost/api/admin/accounting/documents/${doc.id}/download`, { headers: { cookie: ownerCookie } }),
      params(doc.id)
    );
    expect(ownerQuarantined.status).toBe(409);
    const ownerPreview = await ownerDocumentDownload(
      new Request(`http://localhost/api/admin/accounting/documents/${doc.id}/download?preview=1`, { headers: { cookie: ownerCookie } }),
      params(doc.id)
    );
    expect(ownerPreview.status).toBe(409);
    const ownerViaKey = await legacyDownload(
      new Request(`http://localhost/api/accountant/download?key=${encodeURIComponent(doc.storageKey)}`, { headers: { cookie: ownerCookie } })
    );
    expect(ownerViaKey.status).toBe(404);

    const viaKey = await legacyDownload(
      new Request(`http://localhost/api/accountant/download?key=${encodeURIComponent(doc.storageKey)}`, { headers: { cookie: accountant.cookie } })
    );
    expect(viaKey.status).toBe(404);

    const before = await exportPackage.generateExportPackage(
      { legalEntityId: entityA, categories: [], includeDocuments: true },
      ownerScope,
      { generatedBy: "owner", accountantId: null }
    );
    expect(before.zip.toString("latin1")).not.toContain(doc.fileName);

    const rescanned = await documents.rescanBusinessDocument(doc.id);
    expect(rescanned.storageStatus).toBe("AVAILABLE");
    const allowed = await accountantDocumentDownload(
      new Request(`http://localhost/api/accountant/business-documents/${doc.id}/download`, { headers: { cookie: accountant.cookie } }),
      params(doc.id)
    );
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("cache-control")).toContain("no-store");
    expect(await prisma.businessDocumentAccessLog.count({ where: { documentId: doc.id, actorType: "accountant", actorId: accountant.id } })).toBeGreaterThan(0);

    const after = await exportPackage.generateExportPackage(
      { legalEntityId: entityA, categories: [], includeDocuments: true },
      ownerScope,
      { generatedBy: "owner", accountantId: null }
    );
    expect(after.zip.toString("latin1")).toContain(doc.fileName);
  });

  it("rejects files whose contents, size, extension, or declared type fail validation", async () => {
    const mismatch = await documents.uploadBusinessDocument({
      title: `${RUN} signature mismatch`,
      category: "ACCOUNTING",
      fileName: "statement.pdf",
      contentType: "application/pdf",
      bytes: Buffer.from("<html><script>alert(1)</script></html>"),
      legalEntityId: entityA,
    });
    expect(mismatch.storageStatus).toBe("REJECTED");

    const oversized = validation.validateUpload({
      fileName: "large.pdf",
      declaredType: "application/pdf",
      bytes: Buffer.concat([PDF, Buffer.alloc(validation.MAX_DOCUMENT_BYTES)]),
    });
    expect(oversized.ok).toBe(false);
    expect(validation.validateUpload({ fileName: "invoice.pdf.exe", declaredType: "application/pdf", bytes: PDF }).ok).toBe(false);
    expect(validation.validateUpload({ fileName: "image.svg", declaredType: "image/svg+xml", bytes: Buffer.from("<svg/>") }).ok).toBe(false);
    expect(validation.validateUpload({ fileName: "photo.png", declaredType: "application/pdf", bytes: PDF }).ok).toBe(false);
    expect(validation.validateUpload({ fileName: "empty.pdf", declaredType: "application/pdf", bytes: Buffer.alloc(0) }).ok).toBe(false);
  });

  it("rejects the EICAR test file and keeps unscanned files quarantined", async () => {
    const infected = await documents.uploadBusinessDocument({
      title: `${RUN} eicar`,
      category: "ACCOUNTING",
      fileName: "eicar.txt",
      contentType: "text/plain",
      bytes: Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"),
      legalEntityId: entityA,
    });
    expect(infected.storageStatus).toBe("REJECTED");
    expect(infected.quarantineReason).toMatch(/Malware scan rejected/);
    const download = await ownerDocumentDownload(
      new Request(`http://localhost/api/admin/accounting/documents/${infected.id}/download`, { headers: { cookie: ownerCookie } }),
      params(infected.id)
    );
    expect(download.status).toBe(409);

    const previousScan = process.env.CLAMSCAN_PATH;
    const previousClamd = process.env.CLAMDSCAN_PATH;
    const previousConfig = process.env.CLAMD_CONFIG;
    process.env.CLAMSCAN_PATH = "/tmp/ba-release/missing-clamscan";
    delete process.env.CLAMDSCAN_PATH;
    delete process.env.CLAMD_CONFIG;
    const unscanned = await upload("scanner unavailable", { legalEntityId: entityA });
    process.env.CLAMSCAN_PATH = previousScan;
    if (previousClamd) process.env.CLAMDSCAN_PATH = previousClamd;
    if (previousConfig) process.env.CLAMD_CONFIG = previousConfig;
    expect(unscanned.storageStatus).toBe("QUARANTINED");
    expect(unscanned.quarantineReason).toBe(documents.SCAN_UNAVAILABLE_REASON);
    const held = await ownerDocumentDownload(
      new Request(`http://localhost/api/admin/accounting/documents/${unscanned.id}/download`, { headers: { cookie: ownerCookie } }),
      params(unscanned.id)
    );
    expect(held.status).toBe(409);
  });

  it("versions documents, preserves the previous version, and refuses invalid replacements", async () => {
    const doc = await upload("versioned", { legalEntityId: entityA });
    await release(doc.id);
    const replacement = Buffer.from("%PDF-1.4\n% synthetic replacement version\n%%EOF\n");
    const next = await documents.uploadBusinessDocument({
      category: "ACCOUNTING",
      fileName: "versioned-v2.pdf",
      contentType: "application/pdf",
      bytes: replacement,
      versionOfDocumentId: doc.id,
    });
    expect(next.currentVersion).toBe(2);
    expect(next.storageStatus).toBe("AVAILABLE");
    const versions = await prisma.businessDocumentVersion.findMany({ where: { documentId: doc.id } });
    expect(versions.map((v) => v.version)).toEqual([1]);
    expect((await storage.getPrivateObject(versions[0].storageKey)).equals(PDF)).toBe(true);
    expect((await storage.getPrivateObject(next.storageKey)).equals(replacement)).toBe(true);

    await expect(
      documents.uploadBusinessDocument({
        category: "ACCOUNTING",
        fileName: "versioned-v3.pdf",
        contentType: "application/pdf",
        bytes: Buffer.from("not a pdf"),
        versionOfDocumentId: doc.id,
      })
    ).rejects.toThrow(/failed validation/);
    const unchanged = await prisma.businessDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect(unchanged.currentVersion).toBe(2);
    expect(unchanged.storageKey).toBe(next.storageKey);
  });

  it("denies unknown record IDs, other entities, unshared personal tax documents, and archived documents", async () => {
    const accountant = await makeAccountant("document-scope");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const get = (id: string) =>
      accountantDocumentDownload(
        new Request(`http://localhost/api/accountant/business-documents/${id}/download`, { headers: { cookie: accountant.cookie } }),
        params(id)
      );

    expect((await get("does-not-exist")).status).toBe(404);
    expect((await get("../../etc/passwd")).status).toBe(404);

    const other = await upload("other entity", { legalEntityId: entityB });
    await release(other.id);
    expect((await get(other.id)).status).toBe(404);

    const personal = await upload("personal tax", { legalEntityId: entityA, category: "PERSONAL_TAX" });
    await release(personal.id);
    expect((await get(personal.id)).status).toBe(404);
    await prisma.businessDocument.update({ where: { id: personal.id }, data: { sharedWithAccountant: true } });
    expect((await get(personal.id)).status).toBe(200);

    const archived = await upload("archived", { legalEntityId: entityA });
    await release(archived.id);
    await prisma.businessDocument.update({ where: { id: archived.id }, data: { storageStatus: "ARCHIVED", archivedAt: new Date() } });
    expect((await get(archived.id)).status).toBe(404);

    const ownerRouteAsAccountant = await ownerDocumentDownload(
      new Request(`http://localhost/api/admin/accounting/documents/${other.id}/download`, { headers: { cookie: accountant.cookie } }),
      params(other.id)
    );
    expect(ownerRouteAsAccountant.status).toBe(403);
  });

  it("expires package downloads and restricts packages to their generator and scope", async () => {
    const accountant = await makeAccountant("package-owner");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const otherAccountant = await makeAccountant("package-other");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: otherAccountant.id, legalEntityId: entityA } });
    const scope = await access.loadAccountantScope(await accountantContext(accountant.id));
    const pkg = await exportPackage.generateExportPackage(
      { legalEntityId: entityA, categories: [], includeDocuments: false },
      scope,
      { generatedBy: "accountant", accountantId: accountant.id }
    );
    const download = (cookie: string) =>
      accountantPackageDownload(new Request(`http://localhost/api/accountant/business-exports/${pkg.record.id}`, { headers: { cookie } }), params(pkg.record.id));

    const ok = await download(accountant.cookie);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("application/zip");
    expect((await download(otherAccountant.cookie)).status).toBe(404);

    await prisma.accountingExportPackage.update({ where: { id: pkg.record.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await download(accountant.cookie);
    expect(expired.status).toBe(410);
    const ownerExpired = await ownerPackageDownload(new Request(`http://localhost/api/admin/accounting/exports/${pkg.record.id}`), params(pkg.record.id));
    expect(ownerExpired.status).toBe(401);
  });
});

async function accountantContext(id: string) {
  const row = await prisma.accountantAccess.findUniqueOrThrow({ where: { id }, include: { permissions: true } });
  return {
    kind: "accountant" as const,
    permissions: auth.permissionRecordToMap(row.permissions!),
    accountantAccess: row as typeof row & { permissions: NonNullable<typeof row.permissions> },
  };
}

describe("Accountant authentication lifecycle", () => {
  it("refuses to create or accept invitations in restricted release mode", async () => {
    const email = `${RUN}-restricted@example.test`;
    created.invitationEmails.push(email);
    const { token } = await accountantAccess.createAccountantInvitation({ email, legalEntityIds: [entityA], expiresInDays: 2 });
    const previous = process.env.BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS;
    process.env.BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS = "";
    try {
      expect(accountantAccess.accountantInvitationsEnabled()).toBe(false);
      await expect(
        accountantAccess.createAccountantInvitation({ email: `${RUN}-blocked@example.test`, legalEntityIds: [entityA] })
      ).rejects.toThrow(/disabled in restricted release mode/);
      await expect(accountantAccess.acceptAccountantInvitation(token, PASSWORD)).rejects.toThrow(/disabled in restricted release mode/);
      expect(await prisma.accountantInvitation.count({ where: { email: `${RUN}-blocked@example.test` } })).toBe(0);
      expect((await prisma.accountantInvitation.findFirstOrThrow({ where: { email } })).acceptedAt).toBeNull();
      const direct = await accountantAccessAdmin(
        new Request("http://localhost/api/admin/accountant-access", {
          method: "POST",
          headers: { cookie: ownerCookie, "content-type": "application/json" },
          body: JSON.stringify({ email: `${RUN}-direct@example.test`, password: PASSWORD }),
        })
      );
      expect(direct.status).toBe(403);
      expect(await prisma.accountantAccess.count({ where: { email: `${RUN}-direct@example.test` } })).toBe(0);
    } finally {
      process.env.BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS = previous;
    }
  });

  it("accepts an invitation once, rejects expired and revoked invitations, and handles concurrent acceptance", async () => {
    const email = `${RUN}-invite@example.test`;
    created.invitationEmails.push(email);
    const { token } = await accountantAccess.createAccountantInvitation({ email, legalEntityIds: [entityA], brandIds: [brandA], expiresInDays: 2 });
    const results = await Promise.allSettled([
      accountantAccess.acceptAccountantInvitation(token, PASSWORD),
      accountantAccess.acceptAccountantInvitation(token, PASSWORD),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const accepted = results.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ id: string }>;
    created.accountantIds.push(accepted.value.id);
    await expect(accountantAccess.acceptAccountantInvitation(token, PASSWORD)).rejects.toThrow(/already been used/);

    const perms = await prisma.accountantPermission.findUniqueOrThrow({ where: { accountantAccessId: accepted.value.id } });
    expect(perms.canAddAccountingNotes).toBe(false);
    expect(perms.canUploadReceipts).toBe(false);
    expect(perms.canCreateExpenses).toBe(false);
    expect(perms.canEditExpenses).toBe(false);
    expect(perms.canEditExpenseCategories).toBe(false);

    const expiredEmail = `${RUN}-expired@example.test`;
    const expired = await accountantAccess.createAccountantInvitation({ email: expiredEmail, legalEntityIds: [entityA] });
    await prisma.accountantInvitation.update({ where: { id: expired.invitation.id }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    await expect(accountantAccess.acceptAccountantInvitation(expired.token, PASSWORD)).rejects.toThrow(/expired/);

    const revokedEmail = `${RUN}-revoked-invite@example.test`;
    const revoked = await accountantAccess.createAccountantInvitation({ email: revokedEmail, legalEntityIds: [entityA] });
    await prisma.accountantInvitation.update({ where: { id: revoked.invitation.id }, data: { revokedAt: new Date() } });
    await expect(accountantAccess.acceptAccountantInvitation(revoked.token, PASSWORD)).rejects.toThrow(/revoked/);

    await expect(accountantAccess.acceptAccountantInvitation("unknown-token", PASSWORD)).rejects.toThrow(/not valid/);
    const shortEmail = `${RUN}-short@example.test`;
    const short = await accountantAccess.createAccountantInvitation({ email: shortEmail, legalEntityIds: [entityA] });
    await expect(accountantAccess.acceptAccountantInvitation(short.token, "short")).rejects.toThrow(/12 characters/);
    expect((await accountantAccess.getInvitationByToken(short.token))?.acceptedAt).toBeNull();
  });

  it("enrolls an authenticator, requires its code at login, and rejects invalid codes", async () => {
    const accountant = await makeAccountant("totp");
    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

    const passwordOnly = await login(loginRequest({ email: accountant.email, password: PASSWORD }, ip));
    expect(passwordOnly.status).toBe(200);
    expect(passwordOnly.headers.get("set-cookie")).toContain("accountant_session=");

    const secret = totp.generateTotpSecret();
    const encrypted = totp.encryptTotpSecret(secret);
    expect(encrypted.startsWith("enc:v1:")).toBe(true);
    expect(encrypted).not.toContain(secret);
    expect(totp.decryptTotpSecret(encrypted)).toBe(secret);
    expect(totp.verifyTotp(secret, "000000", Date.UTC(2020, 0, 1))).toBe(totp.totpCode(secret, Date.UTC(2020, 0, 1)) === "000000");

    await prisma.accountantAccess.update({ where: { id: accountant.id }, data: { totpSecret: encrypted } });
    expect(totp.verifyTotp(secret, "12ab56")).toBe(false);
    await prisma.accountantAccess.update({ where: { id: accountant.id }, data: { totpEnabled: true } });

    const missingCode = await login(loginRequest({ email: accountant.email, password: PASSWORD }, ip));
    expect(missingCode.status).toBe(401);
    expect(((await missingCode.json()) as { mfaRequired?: boolean }).mfaRequired).toBe(true);

    const valid = totp.totpCode(secret);
    const invalidCode = valid === "000000" ? "111111" : "000000";
    const invalid = await login(loginRequest({ email: accountant.email, password: PASSWORD, totp: invalidCode }, ip));
    expect(invalid.status).toBe(401);
    expect(invalid.headers.get("set-cookie")).toBeNull();

    const wrongPassword = await login(loginRequest({ email: accountant.email, password: "wrong-password-123", totp: valid }, ip));
    expect(wrongPassword.status).toBe(401);

    const successCode = totp.totpCode(secret);
    const success = await login(loginRequest({ email: accountant.email, password: PASSWORD, totp: successCode }, ip));
    expect(success.status).toBe(200);
    const cookie = success.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("accountant_session=");
    expect(cookie.toLowerCase()).toContain("httponly");
    const sessionCookie = cookie.split(";")[0];
    const ctx = await auth.getAccountantPortalContextFromRequest(
      new Request("http://localhost/api/accountant/payments", { headers: { cookie: sessionCookie } })
    );
    expect(ctx?.kind).toBe("accountant");

    const replay = await login(loginRequest({ email: accountant.email, password: PASSWORD, totp: successCode }, ip));
    expect(replay.status).toBe(401);
    expect(replay.headers.get("set-cookie")).toBeNull();

    const issued = success.headers.get("set-cookie") ?? "";
    const fixed = await login(
      new Request("http://localhost/api/accountant/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": ip, cookie: "accountant_session=attacker-chosen-session" },
        body: JSON.stringify({ email: accountant.email, password: PASSWORD, totp: totp.totpCode(secret, Date.now(), 1) }),
      })
    );
    expect(fixed.status).toBe(200);
    const freshCookie = (fixed.headers.get("set-cookie") ?? "").split(";")[0];
    expect(freshCookie.startsWith("accountant_session=")).toBe(true);
    expect(freshCookie).not.toContain("attacker-chosen-session");
    expect(freshCookie).not.toBe(issued.split(";")[0]);
  });

  it("rate limits repeated login attempts", async () => {
    const accountant = await makeAccountant("rate-limit");
    const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
    created.rateLimitKeys.push(`accountant-login:${ip}`);
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      const res = await login(loginRequest({ email: accountant.email, password: "incorrect-password" }, ip));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 8).every((s) => s === 401)).toBe(true);
    expect(statuses).toContain(429);
    const buckets = await prisma.rateLimitBucket.findMany({ where: { key: { contains: ip } }, select: { key: true } });
    created.rateLimitKeys.push(...buckets.map((b) => b.key));
  }, 30_000);

  it("rejects expired sessions, ended sessions, revoked accounts, and expired access", async () => {
    const accountant = await makeAccountant("sessions");
    const request = (cookie: string) => new Request("http://localhost/api/accountant/payments", { headers: { cookie } });
    expect(await auth.getAccountantPortalContextFromRequest(request(accountant.cookie))).not.toBeNull();

    const expiredToken = await new SignJWT({ sv: 0 })
      .setSubject(accountant.id)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 9 * 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(new TextEncoder().encode(process.env.ACCOUNTANT_SESSION_SECRET));
    expect(await auth.getAccountantPortalContextFromRequest(request(`accountant_session=${expiredToken}`))).toBeNull();

    await accountantAccess.revokeAccountantSessions(accountant.id);
    expect(await auth.getAccountantPortalContextFromRequest(request(accountant.cookie))).toBeNull();

    const expiring = await makeAccountant("access-expiry");
    await prisma.accountantAccess.update({ where: { id: expiring.id }, data: { accessExpiresAt: new Date(Date.now() - 1000) } });
    expect(await auth.getAccountantPortalContextFromRequest(request(expiring.cookie))).toBeNull();
    const loginExpired = await login(loginRequest({ email: expiring.email, password: PASSWORD }, `192.0.2.${Math.floor(Math.random() * 200) + 1}`));
    expect(loginExpired.status).toBe(403);

    const revoked = await makeAccountant("revoked");
    await accountantAccess.revokeAccountantAccess(revoked.id);
    expect((await payments(request(revoked.cookie))).status).toBe(401);
    const loginRevoked = await login(loginRequest({ email: revoked.email, password: PASSWORD }, `192.0.2.${Math.floor(Math.random() * 200) + 1}`));
    expect(loginRevoked.status).toBe(403);
  });

  it("limits access by entity and by brand", async () => {
    const entityAccountant = await makeAccountant("entity-scope");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: entityAccountant.id, legalEntityId: entityA } });
    const brandAccountant = await makeAccountant("brand-scope");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: brandAccountant.id, brandId: brandA } });

    await transactions.createTransaction({ type: "EXPENSE", transactionDate: "2025-03-01", amount: "11.00", legalEntityId: entityA, brandId: brandA, counterparty: `${RUN} entity A brand A` });
    await transactions.createTransaction({ type: "EXPENSE", transactionDate: "2025-03-01", amount: "22.00", legalEntityId: entityB, brandId: brandB, counterparty: `${RUN} entity B brand B` });
    await transactions.createTransaction({ type: "EXPENSE", transactionDate: "2025-03-01", amount: "33.00", brandId: brandA, counterparty: `${RUN} brand A only` });

    const entityScope = await access.loadAccountantScope(await accountantContext(entityAccountant.id));
    const brandScope = await access.loadAccountantScope(await accountantContext(brandAccountant.id));
    const visible = async (scope: import("./access").AccountantScope) =>
      (
        await prisma.accountingTransaction.findMany({
          where: { AND: [access.scopeWhere(scope, "brandId") as Prisma.AccountingTransactionWhereInput, { counterparty: { startsWith: RUN } }] },
          select: { counterparty: true },
        })
      ).map((t) => t.counterparty);

    const entityVisible = await visible(entityScope);
    expect(entityVisible).toContain(`${RUN} entity A brand A`);
    expect(entityVisible).not.toContain(`${RUN} entity B brand B`);
    expect(entityVisible).not.toContain(`${RUN} brand A only`);

    const brandVisible = await visible(brandScope);
    expect(brandVisible).toContain(`${RUN} entity A brand A`);
    expect(brandVisible).toContain(`${RUN} brand A only`);
    expect(brandVisible).not.toContain(`${RUN} entity B brand B`);

    expect(access.scopeAllowsRecord(brandScope, { legalEntityId: entityB, brandId: brandB })).toBe(false);
    expect(access.scopeAllowsRecord(entityScope, { legalEntityId: null, brandId: null })).toBe(false);
  });

  it("denies review-note writes to read-only accountants", async () => {
    const accountant = await makeAccountant("read-only-notes");
    const res = await notesPost(
      new Request("http://localhost/api/accountant/notes", {
        method: "POST",
        headers: { cookie: accountant.cookie, "content-type": "application/json" },
        body: JSON.stringify({ body: `${RUN} note`, targetType: "GENERAL" }),
      })
    );
    expect(res.status).toBe(403);
  });
});

describe("Authorization boundaries", () => {
  const routes: Array<[string, (req: Request) => Promise<Response>]> = [
    ["/api/accountant/payments", payments],
    ["/api/accountant/invoices", invoices],
    ["/api/accountant/expenses", expenses],
    ["/api/accountant/transactions", transactionsApi],
    ["/api/accountant/documents", documentsApi],
    ["/api/accountant/receipts", receiptsApi],
    ["/api/accountant/export/invoices", exportInvoices],
    ["/api/accountant/export/payments", exportPayments],
    ["/api/accountant/export/expenses", exportExpenses],
    ["/api/accountant/export/transactions", exportTransactions],
    ["/api/accountant/notes", notesGet],
    ["/api/accountant/download?key=accounting/receipts/x.pdf", legacyDownload],
  ];

  it("rejects anonymous and client-style requests on accountant APIs and exports", async () => {
    for (const [route, handler] of routes) {
      const anonymous = await handler(new Request(`http://localhost${route}`));
      expect([401, 403], route).toContain(anonymous.status);
      const client = await handler(
        new Request(`http://localhost${route}`, { headers: { cookie: "client_session=synthetic; bl_client=synthetic; next-auth.session-token=synthetic" } })
      );
      expect([401, 403], route).toContain(client.status);
    }
  });

  it("rejects anonymous and accountant requests on owner-only endpoints", async () => {
    const accountant = await makeAccountant("owner-endpoint");
    for (const cookie of [undefined, accountant.cookie, "client_session=synthetic"]) {
      const headers: Record<string, string> = cookie ? { cookie } : {};
      const source = await importSource(new Request("http://localhost/api/admin/accounting/imports/any/source", { headers }), params("any"));
      expect(source.status).toBe(401);
      const pkg = await ownerPackageDownload(new Request("http://localhost/api/admin/accounting/exports/any", { headers }), params("any"));
      // Accountant sessions receive 404 for packages they did not generate. The proxy also blocks /api/admin for non-admin sessions.
      expect([401, 403, 404]).toContain(pkg.status);
      expect(pkg.headers.get("content-type")).toContain("application/json");
      const doc = await ownerDocumentDownload(new Request("http://localhost/api/admin/accounting/documents/any/download", { headers }), params("any"));
      expect([401, 403]).toContain(doc.status);
      const admin = await accountantAccessAdmin(
        new Request("http://localhost/api/admin/accountant-access", {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ email: `${RUN}-unauthorized@example.test`, password: PASSWORD }),
        })
      );
      expect(admin.status).toBe(401);
    }
    expect(await prisma.accountantAccess.count({ where: { email: `${RUN}-unauthorized@example.test` } })).toBe(0);
  });

  it("enforces feature permissions for accountant sessions", async () => {
    const limited = await makeAccountant("limited", { canViewPayments: false, canExportReports: false, canDownloadDocuments: false });
    const req = (route: string) => new Request(`http://localhost${route}`, { headers: { cookie: limited.cookie } });
    expect((await payments(req("/api/accountant/payments"))).status).toBe(403);
    expect((await exportPayments(req("/api/accountant/export/payments"))).status).toBe(403);
    expect((await legacyDownload(req("/api/accountant/download?key=accounting/receipts/x.pdf"))).status).toBe(403);
    const doc = await accountantDocumentDownload(req("/api/accountant/business-documents/any/download"), params("any"));
    expect(doc.status).toBe(403);
    const pkg = await accountantPackageDownload(req("/api/accountant/business-exports/any"), params("any"));
    expect(pkg.status).toBe(403);
  });

  it("blocks direct accountant receipt uploads that would bypass quarantine", async () => {
    const uploader = await makeAccountant("receipt-upload", { canUploadReceipts: true });
    const body = JSON.stringify({
      fileName: `${RUN}-receipt.pdf`,
      contentType: "application/pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF.length,
      key: `accounting/receipts/${RUN}-receipt.pdf`,
    });
    const headers = { cookie: uploader.cookie, "content-type": "application/json" };
    const uploadUrl = await receiptUploadUrl(new Request("http://localhost/api/accountant/receipts/upload-url", { method: "POST", headers, body }));
    expect(uploadUrl.status).toBe(403);
    const finalize = await receiptFinalize(new Request("http://localhost/api/accountant/receipts/finalize", { method: "POST", headers, body }));
    expect(finalize.status).toBe(403);
    expect(await prisma.accountingReceipt.count({ where: { fileName: `${RUN}-receipt.pdf` } })).toBe(0);
  });
});

describe("Financial integrity", () => {
  const D = (v: string) => new Prisma.Decimal(v);
  const row = (type: string, amount: string, extra: Partial<{ countsTowardTotals: boolean }> = {}) => ({
    type: type as Prisma.AccountingTransactionCreateInput["type"],
    amount: D(amount),
    countsTowardTotals: extra.countsTowardTotals ?? true,
    categoryId: "category",
    reviewStatus: "REVIEWED" as const,
    reconciliationStatus: "RECONCILED" as const,
    receiptCount: 1,
  });

  it("calculates money exactly with decimal arithmetic", () => {
    expect(money.sumMoney(["0.10", "0.20"]).toFixed(2)).toBe("0.30");
    expect(money.parseAmount("$1,234.56").toFixed(2)).toBe("1234.56");
    expect(() => money.parseAmount("1.005")).toThrow();
    const summary = transactions.computeFinancialSummary({
      transactions: Array.from({ length: 10 }, () => row("INCOME", "0.10")),
      invoices: [],
      payments: [],
      expenses: [],
    });
    expect(summary.recordedRevenue.toFixed(2)).toBe("1.00");
  });

  it("separates refunds, transfers, owner contributions, and owner distributions", () => {
    const summary = transactions.computeFinancialSummary({
      transactions: [
        row("INCOME", "500.00"),
        row("REFUND", "25.50"),
        row("TRANSFER", "900.00"),
        row("OWNER_CONTRIBUTION", "2000.00"),
        row("OWNER_DISTRIBUTION", "300.00"),
        row("LOAN_PAYMENT", "100.00"),
        row("REIMBURSEMENT", "40.00"),
        row("EXPENSE", "75.25"),
      ],
      invoices: [{ total: D("650.00"), balanceRemaining: D("150.00"), status: "SENT" }],
      payments: [
        { amount: D("500.00"), recordStatus: "COMPLETED" },
        { amount: D("999.00"), recordStatus: "FAILED" },
      ],
      expenses: [],
    });
    expect(summary.invoicedRevenue.toFixed(2)).toBe("650.00");
    expect(summary.outstandingInvoices.toFixed(2)).toBe("150.00");
    expect(summary.paymentsReceived.toFixed(2)).toBe("500.00");
    expect(summary.refunds.toFixed(2)).toBe("25.50");
    expect(summary.recordedRevenue.toFixed(2)).toBe("974.50");
    expect(summary.recordedExpenses.toFixed(2)).toBe("75.25");
    expect(summary.ownerContributions.toFixed(2)).toBe("2000.00");

    const fees = transactions.computeFinancialSummary({
      transactions: [
        row("INCOME", "100.00"),
        row("PAYMENT_PROCESSING_FEE", "3.20"),
        { ...row("EXPENSE", "18.00"), receiptCount: 0 },
        { ...row("EXPENSE", "9.00"), reviewStatus: "NEEDS_REVIEW" },
      ],
      invoices: [],
      payments: [{ amount: D("100.00"), recordStatus: "COMPLETED" }],
      expenses: [],
    });
    expect(fees.recordedExpenses.toFixed(2)).toBe("30.20");
    expect(fees.paymentsReceived.toFixed(2)).toBe("100.00");
    expect(fees.missingReceipts).toBe(1);
    expect(fees.pendingReview).toBe(1);
  });

  it("reconciles invoices with payments and keeps linked transactions from double counting", async () => {
    const entity = await entities.createLegalEntity({ proposedName: `${RUN} Reconciliation Entity` });
    created.entityIds.push(entity.id);
    const client = await prisma.studioClient.create({ data: { companyName: `${RUN} reconciliation client` } });
    const project = await prisma.studioProject.create({
      data: { title: `${RUN} reconciliation`, slug: `${RUN}-reconciliation`, client: client.companyName, clientId: client.id, category: "test", location: "test", year: 2025, opening: "", context: "", approach: "", highlight: "", closing: "" },
    });
    const invoice = await prisma.studioInvoice.create({
      data: {
        invoiceNumber: 800000 + Math.floor(Math.random() * 90000),
        clientId: client.id,
        projectId: project.id,
        status: "SENT",
        total: "400.00",
        subtotal: "400.00",
        balanceRemaining: "150.00",
        amountPaid: "250.00",
        issuedAt: new Date("2025-04-01T00:00:00Z"),
        legalEntityId: entity.id,
      },
    });
    const payment = await prisma.studioPayment.create({
      data: { projectId: project.id, invoiceId: invoice.id, amount: "250.00", date: new Date("2025-04-05T00:00:00Z"), legalEntityId: entity.id, recordStatus: "COMPLETED" },
    });
    const linked = await transactions.createTransaction({
      type: "INCOME",
      transactionDate: "2025-04-05",
      amount: "250.00",
      invoiceId: invoice.id,
      paymentId: payment.id,
      legalEntityId: entity.id,
      counterparty: `${RUN} linked receipt`,
    });
    expect(linked.countsTowardTotals).toBe(false);
    const summary = await transactions.loadFinancialSummary({ legalEntityId: entity.id });
    expect(summary.invoicedRevenue.toFixed(2)).toBe("400.00");
    expect(summary.outstandingInvoices.toFixed(2)).toBe("150.00");
    expect(summary.paymentsReceived.toFixed(2)).toBe("250.00");
    expect(summary.recordedRevenue.toFixed(2)).toBe("250.00");

    await prisma.accountingTransaction.deleteMany({ where: { legalEntityId: entity.id } });
    await prisma.studioPayment.deleteMany({ where: { projectId: project.id } });
    await prisma.studioInvoice.delete({ where: { id: invoice.id } });
    await prisma.studioProject.delete({ where: { id: project.id } });
    await prisma.studioClient.delete({ where: { id: client.id } });
  });

  it("keeps brand, entity, and unassigned records separate and respects period boundaries", async () => {
    const entity = await entities.createLegalEntity({ proposedName: `${RUN} Period Entity` });
    created.entityIds.push(entity.id);
    const make = (date: string, amount: string, extra: Record<string, unknown>) =>
      transactions.createTransaction({ type: "EXPENSE", transactionDate: date, amount, counterparty: `${RUN} period`, ...extra });
    await make("2024-12-31", "1.00", { legalEntityId: entity.id });
    await make("2025-01-01", "10.00", { legalEntityId: entity.id, brandId: brandA });
    await make("2025-06-15", "20.00", { legalEntityId: entity.id, brandId: brandB });
    await make("2025-12-31", "30.00", { legalEntityId: entity.id });
    await make("2026-01-01", "100.00", { legalEntityId: entity.id });
    await make("2025-05-01", "7.00", { brandId: brandA, ownershipContext: "UNASSIGNED" });

    const year = await transactions.loadFinancialSummary({
      legalEntityId: entity.id,
      from: new Date("2025-01-01T00:00:00.000Z"),
      to: new Date("2025-12-31T23:59:59.999Z"),
    });
    expect(year.recordedExpenses.toFixed(2)).toBe("60.00");

    const brandOnly = await transactions.loadFinancialSummary({
      legalEntityId: entity.id,
      brandId: brandA,
      from: new Date("2025-01-01T00:00:00.000Z"),
      to: new Date("2025-12-31T23:59:59.999Z"),
    });
    expect(brandOnly.recordedExpenses.toFixed(2)).toBe("10.00");

    const otherBrand = await transactions.loadFinancialSummary({ legalEntityId: entity.id, brandId: brandB });
    expect(otherBrand.recordedExpenses.toFixed(2)).toBe("20.00");
  });

  it("keeps pre-formation imports unassigned after a legal entity is created and detects duplicates", async () => {
    const account = await prisma.financialAccount.create({
      data: { nickname: `${RUN} pre-formation`, accountType: "HISTORICAL_PERSONAL", maskedIdentifier: "•••• 1234" },
    });
    created.accountIds.push(account.id);
    const content = ["Date,Description,Amount,Type", `2023-11-02,${RUN} domain,-18.00,EXPENSE`, `2023-11-03,${RUN} lens,-450.10,EQUIPMENT_PURCHASE`].join("\n");
    const uploadBatch = async (name: string) => {
      const batch = await imports.createImportBatch({
        fileName: name,
        contentType: "text/csv",
        bytes: Buffer.from(content),
        sourceType: "CSV",
        financialAccountId: account.id,
        ownershipContext: "PRE_FORMATION",
      });
      await imports.previewImport(batch.id, { date: "Date", description: "Description", amount: "Amount", type: "Type" });
      return imports.confirmImport(batch.id);
    };
    expect((await uploadBatch(`${RUN}-preformation.csv`)).imported).toBe(2);
    const duplicate = await uploadBatch(`${RUN}-preformation-copy.csv`);
    expect(duplicate.imported).toBe(0);
    expect(duplicate.skippedDuplicates).toBe(2);

    const later = await entities.createLegalEntity({ proposedName: `${RUN} Future LLC` });
    created.entityIds.push(later.id);
    const rows = await prisma.accountingTransaction.findMany({ where: { financialAccountId: account.id } });
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.legalEntityId === null && r.ownershipContext === "PRE_FORMATION")).toBe(true);
    expect(rows.map((r) => r.transactionDate.toISOString().slice(0, 10)).sort()).toEqual(["2023-11-02", "2023-11-03"]);
  });

  it("matches export totals with source records and neutralizes spreadsheet formulas", async () => {
    const entity = await entities.createLegalEntity({ proposedName: `${RUN} Export Entity` });
    created.entityIds.push(entity.id);
    await transactions.createTransaction({ type: "INCOME", transactionDate: "2025-02-01", amount: "123.45", legalEntityId: entity.id, counterparty: `${RUN} income` });
    await transactions.createTransaction({ type: "EXPENSE", transactionDate: "2025-02-02", amount: "23.45", legalEntityId: entity.id, counterparty: `+cmd|'/C calc'!A0 ${RUN}` });
    await transactions.createTransaction({ type: "TRANSFER", transactionDate: "2025-02-03", amount: "999.00", legalEntityId: entity.id, counterparty: `${RUN} transfer` });
    const result = await exportPackage.generateExportPackage(
      { legalEntityId: entity.id, categories: [], includeDocuments: true, taxYear: 2025 },
      ownerScope,
      { generatedBy: "owner", accountantId: null }
    );
    expect(result.manifest.recordCounts.transactions).toBe(3);
    expect(Number(result.manifest.totals.transactionIncome).toFixed(2)).toBe("123.45");
    expect(Number(result.manifest.totals.transactionExpenses).toFixed(2)).toBe("23.45");
    const zipText = result.zip.toString("latin1");
    expect(zipText).not.toContain("\n+cmd");
    for (const value of ["=1+1", "+1+1", "-1+1", "@SUM(A1)", "\t=1", "\r=1"]) {
      expect(csv.neutralizeCsvFormula(value).startsWith("'")).toBe(true);
      expect(legacyCsv.csvEscape(value).replace(/^"/, "").startsWith("'")).toBe(true);
    }
    expect(csv.csvEscape("-42.50")).toBe("-42.50");
  });
});
