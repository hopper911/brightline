import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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
const target = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(target.hostname) || target.pathname !== "/brightline_business_accounting_dev") {
  throw new Error("Security stabilization tests only run against the isolated local database brightline_business_accounting_dev.");
}
process.env.BUSINESS_ACCOUNTING_LOCAL_STORAGE = "1";
process.env.CLAMSCAN_PATH = process.env.CLAMSCAN_PATH || "/opt/homebrew/bin/clamscan";
process.env.CLAMAV_DATABASE_DIR = process.env.CLAMAV_DATABASE_DIR || "/tmp/ba-release/clamdb";
process.env.CLAMDSCAN_PATH = process.env.CLAMDSCAN_PATH || "/opt/homebrew/bin/clamdscan";
process.env.CLAMD_CONFIG = process.env.CLAMD_CONFIG || "/tmp/ba-release/clamd.conf";

const { prisma } = await import("@/lib/prisma");
const entities = await import("./entities");
const documents = await import("./documents");
const imports = await import("./imports");
const access = await import("./access");
const exportPackage = await import("./export-package");
const fileAccess = await import("./file-access");
const storage = await import("./storage");
const auth = await import("@/lib/accountant/auth");
const jwt = await import("@/lib/accountant/jwt");
const { createAccountantSession } = await import("@/lib/accountant/session-store");
const { issueAdminSession } = await import("@/lib/admin-session-store");
const ownerCookie = `admin_access=${await issueAdminSession()}`;
const { GET: accountantDocumentDownload } = await import("@/app/api/accountant/business-documents/[id]/download/route");
const { GET: ownerDocumentDownload } = await import("@/app/api/admin/accounting/documents/[id]/download/route");
const { GET: accountantPackageDownload } = await import("@/app/api/accountant/business-exports/[id]/route");
const { GET: legacyDownload } = await import("@/app/api/accountant/download/route");
const { GET: importSource } = await import("@/app/api/admin/accounting/imports/[id]/source/route");
const { GET: transactionsApi } = await import("@/app/api/accountant/transactions/route");
const { GET: leadsExport } = await import("@/app/api/admin/leads/export/route");

const RUN = `basec-${randomUUID().slice(0, 8)}`;
const PDF = Buffer.from(`%PDF-1.4\n% synthetic security document ${RUN}\n%%EOF\n`);
const EICAR = Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*");
const STORAGE_ROOT = path.join(process.cwd(), ".business-accounting-storage");
const FAKE_DIR = mkdtempSync(path.join(os.tmpdir(), "ba-sec-scanner-"));

function fakeScanner(name: string, body: string): string {
  const file = path.join(FAKE_DIR, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o700);
  return file;
}
const FAILING_SCANNER = fakeScanner("fail.sh", "exit 2");
const SLOW_CLEAN_SCANNER = fakeScanner("slow-clean.sh", "sleep 2\nexit 0");

async function withScanner<T>(mode: "missing" | "failing" | "slow", fn: () => Promise<T>): Promise<T> {
  const saved = { scan: process.env.CLAMSCAN_PATH, clamd: process.env.CLAMDSCAN_PATH, config: process.env.CLAMD_CONFIG };
  delete process.env.CLAMD_CONFIG;
  if (mode === "missing") {
    delete process.env.CLAMDSCAN_PATH;
    process.env.CLAMSCAN_PATH = path.join(FAKE_DIR, "does-not-exist");
  } else {
    process.env.CLAMDSCAN_PATH = mode === "failing" ? FAILING_SCANNER : SLOW_CLEAN_SCANNER;
  }
  try {
    return await fn();
  } finally {
    process.env.CLAMSCAN_PATH = saved.scan;
    if (saved.clamd) process.env.CLAMDSCAN_PATH = saved.clamd;
    else delete process.env.CLAMDSCAN_PATH;
    if (saved.config) process.env.CLAMD_CONFIG = saved.config;
  }
}

function countStoredObjects(area: string, nameIncludes?: string): number {
  const root = path.join(STORAGE_ROOT, "accounting", "business-documents", area);
  if (!existsSync(root)) return 0;
  let n = 0;
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (!nameIncludes || entry.includes(nameIncludes)) n += 1;
    }
  };
  walk(root);
  return n;
}

const created = { entityIds: [] as string[], brandIds: [] as string[], accountantIds: [] as string[], leadIds: [] as string[], expenseIds: [] as string[] };
let entityA = "";
let entityB = "";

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
  const row = await prisma.accountantAccess.create({
    data: {
      email: `${RUN}-${label}@example.test`,
      passwordHash: await auth.hashAccountantPassword("synthetic-password-123"),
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
  return { id: row.id, cookie: `accountant_session=${token}` };
}

async function accountantContext(id: string) {
  const row = await prisma.accountantAccess.findUniqueOrThrow({ where: { id }, include: { permissions: true } });
  return {
    kind: "accountant" as const,
    permissions: auth.permissionRecordToMap(row.permissions!),
    accountantAccess: row as typeof row & { permissions: NonNullable<typeof row.permissions> },
  };
}

async function upload(title: string, extra: Record<string, unknown> = {}) {
  return documents.uploadBusinessDocument({
    title: `${RUN} ${title}`,
    category: "ACCOUNTING",
    fileName: `${title.replace(/\W+/g, "-")}.pdf`,
    contentType: "application/pdf",
    bytes: Buffer.from(`%PDF-1.4\n% ${RUN} ${title} ${randomUUID()}\n%%EOF\n`),
    legalEntityId: entityA,
    ...extra,
  });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const ownerGet = (id: string, query = "") =>
  ownerDocumentDownload(new Request(`http://localhost/api/admin/accounting/documents/${id}/download${query}`, { headers: { cookie: ownerCookie } }), params(id));
const accountantGet = (id: string, cookie: string) =>
  accountantDocumentDownload(new Request(`http://localhost/api/accountant/business-documents/${id}/download`, { headers: { cookie } }), params(id));
const keyGet = (key: string, cookie: string) =>
  legacyDownload(new Request(`http://localhost/api/accountant/download?key=${encodeURIComponent(key)}`, { headers: { cookie } }));
const archive = (id: string) => prisma.businessDocument.update({ where: { id }, data: { storageStatus: "ARCHIVED", archivedAt: new Date() } });

beforeAll(async () => {
  const a = await entities.createLegalEntity({ proposedName: `${RUN} Entity A`, formationJurisdiction: "New Jersey" });
  const b = await entities.createLegalEntity({ proposedName: `${RUN} Entity B`, formationJurisdiction: "New York" });
  entityA = a.id;
  entityB = b.id;
  created.entityIds.push(a.id, b.id);
});

afterAll(async () => {
  await prisma.accountingExportPackage.deleteMany({
    where: { OR: [{ legalEntityId: { in: created.entityIds } }, { generatedByAccountantId: { in: created.accountantIds } }] },
  });
  await prisma.businessDocument.deleteMany({ where: { OR: [{ legalEntityId: { in: created.entityIds } }, { title: { startsWith: RUN } }] } });
  await prisma.accountingTransaction.deleteMany({
    where: { OR: [{ legalEntityId: { in: created.entityIds } }, { counterparty: { startsWith: RUN } }] },
  });
  await prisma.transactionImportBatch.deleteMany({ where: { fileName: { startsWith: RUN } } });
  await prisma.studioExpense.deleteMany({ where: { id: { in: created.expenseIds } } });
  await prisma.lead.deleteMany({ where: { id: { in: created.leadIds } } });
  await prisma.accountantEntityGrant.deleteMany({ where: { accountantAccessId: { in: created.accountantIds } } });
  await prisma.accountantPermission.deleteMany({ where: { accountantAccessId: { in: created.accountantIds } } });
  await prisma.accountantAuditLog.deleteMany({ where: { actorAccountantId: { in: created.accountantIds } } });
  await prisma.accountantAccess.deleteMany({ where: { id: { in: created.accountantIds } } });
  await prisma.businessProfileChange.deleteMany({ where: { legalEntityId: { in: created.entityIds } } });
  await prisma.formationChecklistItem.deleteMany({ where: { legalEntityId: { in: created.entityIds } } });
  await prisma.legalEntity.deleteMany({ where: { id: { in: created.entityIds } } });
  await prisma.$disconnect();
  rmSync(FAKE_DIR, { recursive: true, force: true });
});

describe("SEC-01 lifecycle and malware status are independent", () => {
  it("records a per-file scan disposition for clean, unavailable, failed, and infected uploads", async () => {
    const clean = await upload("clean disposition");
    expect(clean.scanStatus).toBe("CLEAN");
    expect(clean.scannedSha256).toBe(clean.sha256);

    const unavailable = await withScanner("missing", () => upload("scanner unavailable"));
    expect(unavailable.storageStatus).toBe("QUARANTINED");
    expect(unavailable.scanStatus).toBe("UNAVAILABLE");

    const failed = await withScanner("failing", () => upload("scanner failure"));
    expect(failed.storageStatus).toBe("QUARANTINED");
    expect(failed.scanStatus).toBe("FAILED");
    expect(failed.quarantineReason).toBe(documents.SCAN_FAILED_REASON);
    expect((await ownerGet(failed.id)).status).toBe(409);

    const infected = await documents.uploadBusinessDocument({
      title: `${RUN} eicar`,
      category: "ACCOUNTING",
      fileName: "eicar.txt",
      contentType: "text/plain",
      bytes: EICAR,
      legalEntityId: entityA,
    });
    expect(infected.storageStatus).toBe("REJECTED");
    expect(infected.scanStatus).toBe("INFECTED");
  });

  it("keeps an archived quarantined document undownloadable on every path", async () => {
    const doc = await withScanner("missing", () => upload("archived quarantine"));
    await archive(doc.id);
    expect((await ownerGet(doc.id)).status).toBe(409);
    expect((await ownerGet(doc.id, "?preview=1")).status).toBe(409);
    expect((await keyGet(doc.storageKey, ownerCookie)).status).toBe(404);
  });

  it("keeps an archived rejected document undownloadable", async () => {
    const doc = await documents.uploadBusinessDocument({
      title: `${RUN} archived eicar`,
      category: "ACCOUNTING",
      fileName: "archived-eicar.txt",
      contentType: "text/plain",
      bytes: EICAR,
      legalEntityId: entityA,
    });
    await archive(doc.id);
    expect((await ownerGet(doc.id)).status).toBe(409);
    expect((await keyGet(doc.storageKey, ownerCookie)).status).toBe(404);
  });

  it("refuses to restore a document whose current bytes were never cleared", async () => {
    const doc = await withScanner("missing", () => upload("restore quarantine"));
    // A legacy record whose reason was cleared without a scan must still be treated as unscanned.
    const archived = await prisma.businessDocument.update({
      where: { id: doc.id },
      data: { storageStatus: "ARCHIVED", quarantineReason: null, archivedAt: new Date() },
    });
    expect(fileAccess.documentRestorable(archived)).toBe(false);
    expect((await ownerGet(doc.id)).status).toBe(409);
  });

  it("does not trust an AVAILABLE lifecycle status without a clean scan of the current bytes", async () => {
    const accountant = await makeAccountant("legacy-available");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const doc = await withScanner("missing", () => upload("legacy manual release"));
    await prisma.businessDocument.update({ where: { id: doc.id }, data: { storageStatus: "AVAILABLE", quarantineReason: null } });
    expect((await ownerGet(doc.id)).status).toBe(409);
    expect((await accountantGet(doc.id, accountant.cookie)).status).toBe(409);
    expect((await keyGet(doc.storageKey, accountant.cookie)).status).toBe(404);
    const pkg = await exportPackage.generateExportPackage({ legalEntityId: entityA, categories: [], includeDocuments: true }, ownerScope, {
      generatedBy: "owner",
      accountantId: null,
    });
    expect(pkg.zip.toString("latin1")).not.toContain(doc.fileName);
  });

  it("lets the owner, but not accountants, download an archived clean document", async () => {
    const accountant = await makeAccountant("archived-clean");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const doc = await upload("archived clean");
    await archive(doc.id);
    expect((await ownerGet(doc.id)).status).toBe(200);
    expect((await keyGet(doc.storageKey, ownerCookie)).status).toBe(200);
    expect((await accountantGet(doc.id, accountant.cookie)).status).toBe(404);
    expect((await keyGet(doc.storageKey, accountant.cookie)).status).toBe(404);
    const restorable = await prisma.businessDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect(fileAccess.documentRestorable(restorable)).toBe(true);
  });

  it("denies anonymous, unpermitted, and out-of-scope direct downloads", async () => {
    const doc = await upload("direct download");
    const anonymous = await ownerDocumentDownload(new Request(`http://localhost/api/admin/accounting/documents/${doc.id}/download`), params(doc.id));
    expect(anonymous.status).toBe(401);
    const noDownload = await makeAccountant("no-download", { canDownloadDocuments: false });
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: noDownload.id, legalEntityId: entityA } });
    expect((await accountantGet(doc.id, noDownload.cookie)).status).toBe(403);
    expect((await keyGet(doc.storageKey, noDownload.cookie)).status).toBe(403);
    const otherEntity = await makeAccountant("other-entity");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: otherEntity.id, legalEntityId: entityB } });
    expect((await accountantGet(doc.id, otherEntity.cookie)).status).toBe(404);
    expect((await keyGet(doc.storageKey, otherEntity.cookie)).status).toBe(404);
  });

  it("includes only scan-cleared documents in export packages", async () => {
    const clean = await upload("export clean");
    const held = await withScanner("missing", () => upload("export held"));
    const pkg = await exportPackage.generateExportPackage({ legalEntityId: entityA, categories: [], includeDocuments: true }, ownerScope, {
      generatedBy: "owner",
      accountantId: null,
    });
    const zip = pkg.zip.toString("latin1");
    expect(zip).toContain(clean.fileName);
    expect(zip).not.toContain(held.fileName);
  });
});

describe("SEC-02 version scan state, races, and checksums", () => {
  it("keeps each version's scan disposition when a replacement is uploaded", async () => {
    const doc = await upload("versioned clean");
    const v2 = await withScanner("missing", () =>
      documents.uploadBusinessDocument({
        category: "ACCOUNTING",
        fileName: "versioned-v2.pdf",
        contentType: "application/pdf",
        bytes: Buffer.from(`%PDF-1.4\n% ${RUN} v2\n%%EOF\n`),
        versionOfDocumentId: doc.id,
      })
    );
    expect(v2.currentVersion).toBe(2);
    expect(v2.scanStatus).toBe("UNAVAILABLE");
    const [v1] = await prisma.businessDocumentVersion.findMany({ where: { documentId: doc.id } });
    expect(v1.scanStatus).toBe("CLEAN");
    expect(v1.scannedSha256).toBe(v1.sha256);
    expect((await ownerGet(doc.id)).status).toBe(409);
    expect((await ownerGet(doc.id, "?version=1")).status).toBe(200);
    expect((await keyGet(v1.storageKey, ownerCookie)).status).toBe(200);
  });

  it("blocks historical versions that were never scanned", async () => {
    const doc = await upload("historical unscanned");
    await documents.uploadBusinessDocument({
      category: "ACCOUNTING",
      fileName: "historical-v2.pdf",
      contentType: "application/pdf",
      bytes: Buffer.from(`%PDF-1.4\n% ${RUN} historical v2\n%%EOF\n`),
      versionOfDocumentId: doc.id,
    });
    const [v1] = await prisma.businessDocumentVersion.findMany({ where: { documentId: doc.id } });
    await prisma.businessDocumentVersion.update({ where: { id: v1.id }, data: { scanStatus: "NOT_SCANNED", scannedSha256: null, scannedAt: null } });
    expect((await ownerGet(doc.id, "?version=1")).status).toBe(409);
    expect((await keyGet(v1.storageKey, ownerCookie)).status).toBe(404);
  });

  it("serializes concurrent replacements and removes the losing upload", async () => {
    const doc = await upload("concurrent replacement");
    const replace = (label: string) =>
      documents.uploadBusinessDocument({
        category: "ACCOUNTING",
        fileName: `${RUN}-${label}.pdf`,
        contentType: "application/pdf",
        bytes: Buffer.from(`%PDF-1.4\n% ${RUN} ${label}\n%%EOF\n`),
        versionOfDocumentId: doc.id,
      });
    const results = await Promise.allSettled([replace("race-a"), replace("race-b")]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    const final = await prisma.businessDocument.findUniqueOrThrow({ where: { id: doc.id } });
    const versions = await prisma.businessDocumentVersion.findMany({ where: { documentId: doc.id }, orderBy: { version: "asc" } });
    expect(final.currentVersion).toBe(1 + fulfilled.length);
    expect(versions.map((v) => v.version)).toEqual(fulfilled.length === 2 ? [1, 2] : [1]);
    for (const r of rejected) expect(String(r.reason?.message)).toMatch(/changed while the new version was uploading/);
    expect(countStoredObjects("quarantine", `${RUN}-race-a`) + countStoredObjects("quarantine", `${RUN}-race-b`)).toBe(fulfilled.length);
  });

  it("discards a scan result that completes after the document changed", async () => {
    const doc = await withScanner("missing", () => upload("stale scan"));
    const pending = withScanner("slow", () => documents.rescanBusinessDocument(doc.id));
    await new Promise((r) => setTimeout(r, 500));
    const replaced = await withScanner("missing", () =>
      documents.uploadBusinessDocument({
        category: "ACCOUNTING",
        fileName: "stale-v2.pdf",
        contentType: "application/pdf",
        bytes: Buffer.from(`%PDF-1.4\n% ${RUN} stale v2\n%%EOF\n`),
        versionOfDocumentId: doc.id,
      })
    );
    await expect(pending).rejects.toThrow(/changed while it was being scanned/);
    const final = await prisma.businessDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect(final.storageKey).toBe(replaced.storageKey);
    expect(final.storageStatus).toBe("QUARANTINED");
    expect(final.scanStatus).toBe("UNAVAILABLE");
  });

  it("allows only one of two concurrent rescans to apply", async () => {
    const doc = await withScanner("missing", () => upload("concurrent rescan"));
    const results = await Promise.allSettled([documents.rescanBusinessDocument(doc.id), documents.rescanBusinessDocument(doc.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const final = await prisma.businessDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect(final.storageStatus).toBe("AVAILABLE");
    expect(final.scanStatus).toBe("CLEAN");
    expect(final.scannedSha256).toBe(final.sha256);
  });

  it("keeps a document quarantined when the stored bytes do not match the recorded checksum", async () => {
    const doc = await withScanner("missing", () => upload("checksum mismatch"));
    writeFileSync(path.join(STORAGE_ROOT, doc.storageKey), Buffer.from(`%PDF-1.4\n% tampered ${RUN}\n%%EOF\n`));
    const result = await documents.rescanBusinessDocument(doc.id);
    expect(result.storageStatus).toBe("QUARANTINED");
    expect(result.scanStatus).toBe("FAILED");
    expect(result.quarantineReason).toBe(documents.CHECKSUM_MISMATCH_REASON);
    expect(result.scannedSha256).not.toBe(result.sha256);
    expect((await ownerGet(doc.id)).status).toBe(409);
  });
});

describe("SEC-03 import source security", () => {
  const csv = (rows: string[]) => Buffer.from(["Date,Description,Amount", ...rows].join("\n"));
  const createBatch = (fileName: string, bytes: Buffer, contentType = "text/csv", extra: Record<string, unknown> = {}) =>
    imports.createImportBatch({ fileName: `${RUN}-${fileName}`, contentType, bytes, sourceType: "CSV", ...extra });

  it("rejects disallowed, disguised, non-UTF-8, oversized, and infected sources before storing them", async () => {
    const before = countStoredObjects("imports");
    await expect(createBatch("statement.docx", Buffer.from("PK\u0003\u0004synthetic"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).rejects.toThrow(/CSV, TXT, PDF, or XLSX/);
    await expect(createBatch("statement.exe", Buffer.from("MZ synthetic"), "application/octet-stream")).rejects.toThrow(/not allowed/);
    await expect(createBatch("statement.html", Buffer.from("<html></html>"), "text/html")).rejects.toThrow();
    await expect(createBatch("statement.pdf", Buffer.from("not a pdf"), "application/pdf")).rejects.toThrow(/do not match/);
    await expect(createBatch("latin1.csv", Buffer.from([0x44, 0x61, 0x74, 0x65, 0x0a, 0xff, 0xfe, 0x41]))).rejects.toThrow(/UTF-8/);
    await expect(createBatch("too-many-rows.csv", csv(Array.from({ length: imports.MAX_IMPORT_ROWS + 1 }, (_, i) => `2026-01-01,row ${i},1.00`)))).rejects.toThrow(/limited to/);
    await expect(createBatch("too-many-columns.csv", Buffer.from(Array.from({ length: imports.MAX_IMPORT_COLUMNS + 1 }, (_, i) => `c${i}`).join(",") + "\n1"))).rejects.toThrow(/columns/);
    await expect(createBatch("too-large.csv", Buffer.alloc(imports.MAX_IMPORT_BYTES + 1, 0x41))).rejects.toThrow(/5 MB/);
    await expect(createBatch("eicar.txt", EICAR, "text/plain")).rejects.toThrow(/Malware scan rejected/);
    expect(countStoredObjects("imports")).toBe(before);
    expect(await prisma.transactionImportBatch.count({ where: { fileName: { startsWith: RUN } } })).toBe(0);
  });

  it("removes the stored source when the database write fails", async () => {
    const before = countStoredObjects("imports");
    await expect(createBatch("orphan.csv", csv(["2026-01-02,orphan,1.00"]), "text/csv", { brandId: "missing-brand-id" })).rejects.toThrow();
    expect(countStoredObjects("imports")).toBe(before);
  });

  it("serves the source file only after a clean scan of the stored bytes", async () => {
    const held = await withScanner("missing", () => createBatch("held.csv", csv(["2026-01-03,held,1.00"])));
    expect(held.scanStatus).toBe("UNAVAILABLE");
    const heldRes = await importSource(new Request(`http://localhost/api/admin/accounting/imports/${held.id}/source`, { headers: { cookie: ownerCookie } }), params(held.id));
    expect(heldRes.status).toBe(409);

    const clean = await createBatch("clean.csv", csv(["2026-01-04,clean,1.00"]));
    expect(clean.scanStatus).toBe("CLEAN");
    const ok = await importSource(new Request(`http://localhost/api/admin/accounting/imports/${clean.id}/source`, { headers: { cookie: ownerCookie } }), params(clean.id));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(ok.headers.get("content-type")).toBe("application/octet-stream");

    writeFileSync(path.join(STORAGE_ROOT, clean.storageKey!), "Date,Description,Amount\n2026-01-04,tampered,9.99\n");
    const tampered = await importSource(new Request(`http://localhost/api/admin/accounting/imports/${clean.id}/source`, { headers: { cookie: ownerCookie } }), params(clean.id));
    expect(tampered.status).toBe(409);

    const anonymous = await importSource(new Request(`http://localhost/api/admin/accounting/imports/${clean.id}/source`), params(clean.id));
    expect(anonymous.status).toBe(401);
  });

  it("imports rows only once when the same batch is confirmed concurrently", async () => {
    const batch = await createBatch("concurrent.csv", csv([`2026-02-01,${RUN} concurrent one,-10.00`, `2026-02-02,${RUN} concurrent two,-20.00`]));
    await imports.previewImport(batch.id, { date: "Date", description: "Description", amount: "Amount" });
    const results = await Promise.all([imports.confirmImport(batch.id), imports.confirmImport(batch.id), imports.confirmImport(batch.id)]);
    expect(results.filter((r) => !r.alreadyConfirmed)).toHaveLength(1);
    expect(results.reduce((n, r) => n + r.imported, 0)).toBe(2);
    expect(await prisma.accountingTransaction.count({ where: { importBatchId: batch.id } })).toBe(2);
    await expect(imports.previewImport(batch.id, { date: "Date", description: "Description", amount: "Amount" })).rejects.toThrow(/already been confirmed/);
  });

  it("neutralizes spreadsheet formulas in the admin leads export", async () => {
    const lead = await prisma.lead.create({ data: { name: `=HYPERLINK("http://example.test","${RUN}")`, email: `${RUN}@example.test` } as never });
    created.leadIds.push(lead.id);
    const res = await leadsExport(new Request("http://localhost/api/admin/leads/export", { headers: { cookie: ownerCookie } }));
    expect(res.status).toBe(200);
    const body = await res.text();
    const line = body.split(/\r?\n/).find((l) => l.includes(RUN) && l.includes("HYPERLINK"));
    expect(line).toBeDefined();
    expect(line).toContain(`"'=HYPERLINK(`);
  });
});

describe("SEC-07 and SEC-09 accountant authorization", () => {
  it("gives an accountant without grants no records, including unassigned ones", async () => {
    const accountant = await makeAccountant("no-grants");
    const scope = await access.loadAccountantScope(await accountantContext(accountant.id));
    expect(scope.includeUnassigned).toBe(false);
    expect(access.scopeAllowsRecord(scope, { legalEntityId: null, brandId: null })).toBe(false);
    expect(access.scopeWhere(scope)).toEqual({ id: { in: [] } });
    await prisma.accountingTransaction.create({
      data: { transactionDate: new Date("2026-03-01"), amount: "12.34", type: "EXPENSE", counterparty: `${RUN} unassigned`, countsTowardTotals: true },
    });
    const res = await transactionsApi(new Request("http://localhost/api/accountant/transactions", { headers: { cookie: accountant.cookie } }));
    const text = await res.text();
    expect(text).not.toContain(`${RUN} unassigned`);
  });

  it("still honors an explicit unassigned-records grant", async () => {
    const accountant = await makeAccountant("explicit-unassigned");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, includeUnassigned: true } });
    const scope = await access.loadAccountantScope(await accountantContext(accountant.id));
    expect(access.scopeAllowsRecord(scope, { legalEntityId: null, brandId: null })).toBe(true);
    expect(access.scopeAllowsRecord(scope, { legalEntityId: entityA, brandId: null })).toBe(false);
  });

  it("never lets export permission override view and download permissions", async () => {
    const accountant = await makeAccountant("export-only", {
      canViewInvoices: false,
      canViewPayments: false,
      canViewExpenses: false,
      canViewTransactions: false,
      canDownloadDocuments: false,
      canExportReports: true,
    });
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const doc = await upload("export-only document");
    await prisma.accountingTransaction.create({
      data: { transactionDate: new Date("2026-03-02"), amount: "55.00", type: "EXPENSE", counterparty: `${RUN} entity tx`, legalEntityId: entityA, countsTowardTotals: true },
    });
    const ctx = await accountantContext(accountant.id);
    const scope = await access.loadAccountantScope(ctx);
    const pkg = await exportPackage.generateExportPackage(
      { legalEntityId: entityA, categories: [], includeDocuments: true },
      scope,
      { generatedBy: "accountant", accountantId: accountant.id },
      {
        canViewTransactions: false,
        canViewInvoices: false,
        canViewPayments: false,
        canViewExpenses: false,
        canDownloadDocuments: false,
      }
    );
    expect(pkg.manifest.sections).toEqual([]);
    expect(pkg.manifest.recordCounts.transactions).toBe(0);
    expect(pkg.manifest.recordCounts.documents).toBe(0);
    expect(pkg.manifest.totals).toBeDefined();
    const zip = pkg.zip.toString("latin1");
    expect(zip).not.toContain(doc.fileName);
    expect(zip).not.toContain(`${RUN} entity tx`);
  });

  it("blocks package downloads after a section permission or the account is revoked", async () => {
    const accountant = await makeAccountant("package-revocation");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: accountant.id, legalEntityId: entityA } });
    const ctx = await accountantContext(accountant.id);
    const scope = await access.loadAccountantScope(ctx);
    const pkg = await exportPackage.generateExportPackage(
      { legalEntityId: entityA, categories: [], includeDocuments: false },
      scope,
      { generatedBy: "accountant", accountantId: accountant.id },
      exportPackage.OWNER_PACKAGE_PERMISSIONS
    );
    const download = () =>
      accountantPackageDownload(new Request(`http://localhost/api/accountant/business-exports/${pkg.record.id}`, { headers: { cookie: accountant.cookie } }), params(pkg.record.id));
    expect((await download()).status).toBe(200);
    await prisma.accountantPermission.update({ where: { accountantAccessId: accountant.id }, data: { canViewInvoices: false } });
    expect((await download()).status).toBe(403);
    await prisma.accountantPermission.update({ where: { accountantAccessId: accountant.id }, data: { canViewInvoices: true } });
    await prisma.accountantAccess.update({ where: { id: accountant.id }, data: { revokedAt: new Date() } });
    expect((await download()).status).toBe(401);
  });

  it("requires the expense permission for receipt files on the legacy key route", async () => {
    const key = `accounting/receipts/${RUN}/receipt.pdf`;
    await storage.putPrivateObject(key, PDF, "application/pdf");
    const expense = await prisma.studioExpense.create({
      data: { amount: "9.99", category: "Synthetic", title: `${RUN} receipt expense`, receiptKey: key, legalEntityId: entityA },
    });
    created.expenseIds.push(expense.id);
    const noExpenses = await makeAccountant("no-expenses", { canViewExpenses: false });
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: noExpenses.id, legalEntityId: entityA } });
    expect((await keyGet(key, noExpenses.cookie)).status).toBe(404);
    const withExpenses = await makeAccountant("with-expenses");
    await prisma.accountantEntityGrant.create({ data: { accountantAccessId: withExpenses.id, legalEntityId: entityA } });
    expect((await keyGet(key, withExpenses.cookie)).status).toBe(200);
    await storage.deletePrivateObject(key);
  });
});
