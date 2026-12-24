import { expect, test, type Browser, type Page } from "@playwright/test";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { SignJWT } from "jose";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

function loadDevelopmentEnv() {
  const text = readFileSync(path.resolve(process.cwd(), ".env.development.local"), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}
loadDevelopmentEnv();

const target = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(target.hostname) || target.pathname !== "/brightline_business_accounting_dev") {
  throw new Error("Browser workflow tests only run against brightline_business_accounting_dev on localhost.");
}

const prisma = new PrismaClient();
const RUN = `bae2e-${randomUUID().slice(0, 8)}`;
const ENTITY = `${RUN} Proposed Business`;
const OTHER_ENTITY = `${RUN} Other Business`;
const BRAND = `${RUN} Brand`;
const RESTRICTED_BRAND = `${RUN} Restricted Brand`;
const ACCOUNTANT_EMAIL = `${RUN}-accountant@example.test`;
const ACCOUNTANT_PASSWORD = "synthetic-browser-password-123";
const PDF = Buffer.from("%PDF-1.4\n% synthetic browser workflow document\n%%EOF\n");

const state: {
  entityId?: string;
  otherEntityId?: string;
  registrationId?: string;
  transactionId?: string;
  documentId?: string;
  otherDocumentId?: string;
  invitationPath?: string;
  totpSecret?: string;
  packageHref?: string;
  restrictedBrandDocumentId?: string;
  personalTaxDocumentId?: string;
  quarantinedDocumentId?: string;
  taxWorkspaceId?: string;
  requestId?: string;
} = {};

/** Reset only localhost login counters in the isolated development database. */
async function resetLocalLoginCounters() {
  await prisma.rateLimitBucket.deleteMany({
    where: {
      OR: [
        { key: { startsWith: "accountant-login:127.0.0.1" } },
        { key: { startsWith: "accountant-login:::1" } },
        { key: { startsWith: "admin-login:127.0.0.1" } },
        { key: { startsWith: "admin-login:::1" } },
        { key: { startsWith: "admin-login-burst:127.0.0.1" } },
        { key: { startsWith: "admin-login-burst:::1" } },
      ],
    },
  });
}

function base32Decode(secret: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totpCode(secret: string, timeMs = Date.now()): string {
  const counter = Math.floor(timeMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | hmac[offset + 3];
  return String(binary % 1_000_000).padStart(6, "0");
}

async function ownerLogin(page: Page) {
  await page.goto("/admin/login?next=%2Fadmin%2Faccounting", { waitUntil: "networkidle" });
  await page.locator("#code").fill(process.env.ADMIN_ACCESS_CODE ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin\/accounting/);
}

async function expectFlash(page: Page, pattern: RegExp) {
  await expect(page.getByRole("status").filter({ hasText: pattern }).first()).toBeVisible({ timeout: 20_000 });
}

function formWith(page: Page, button: string) {
  return page.locator("form").filter({ has: page.getByRole("button", { name: button, exact: true }) });
}

async function selectByLabel(scope: ReturnType<Page["locator"]>, name: string, label: string | RegExp) {
  const select = scope.locator(`select[name="${name}"]`);
  const options = await select.locator("option").allTextContents();
  const match = options.find((o) => (typeof label === "string" ? o.includes(label) : label.test(o)));
  if (!match) throw new Error(`No option matching ${label} in ${name}: ${options.join(", ")}`);
  await select.selectOption({ label: match });
}

test.describe.configure({ mode: "serial" });

const OWNER_STATE = "/tmp/ba-e2e-owner-state.json";

test.describe("Business owner workflow", () => {
  test.use({ storageState: OWNER_STATE });

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined });
    const page = await context.newPage();
    await resetLocalLoginCounters();
    await ownerLogin(page);
    await context.storageState({ path: OWNER_STATE });
    await context.close();
  });

  test("1. creates a proposed business", async ({ page }) => {
    await page.goto("/admin/accounting/businesses");
    const form = formWith(page, "Create proposed business");
    await form.locator('input[name="proposedName"]').fill(ENTITY);
    await form.locator('[name="formationJurisdiction"]').fill("New Jersey");
    await form.getByRole("button", { name: "Create proposed business" }).click();
    await expectFlash(page, /created/i);
    await expect(page.getByRole("row").filter({ hasText: ENTITY })).toBeVisible();
    const entity = await prisma.legalEntity.findFirstOrThrow({ where: { proposedName: ENTITY } });
    expect(entity.formationStatus).toBe("PROPOSED");
    state.entityId = entity.id;

    const other = await prisma.legalEntity.create({ data: { proposedName: OTHER_ENTITY, formationJurisdiction: "New York" } });
    state.otherEntityId = other.id;
  });

  test("2. assigns a brand", async ({ page }) => {
    await page.goto("/admin/accounting/businesses");
    const brandForm = formWith(page, "Add brand");
    await brandForm.locator('input[name="name"]').fill(BRAND);
    await brandForm.getByRole("button", { name: "Add brand" }).click();
    await expectFlash(page, /brand/i);

    await page.goto("/admin/accounting/businesses");
    const assign = page.locator("li").filter({ hasText: BRAND }).locator("form").filter({ has: page.getByRole("button", { name: "Assign", exact: true }) });
    await selectByLabel(assign, "legalEntityId", ENTITY);
    await assign.getByRole("button", { name: "Assign", exact: true }).click();
    await expectFlash(page, /assign/i);
    const brand = await prisma.businessBrand.findFirstOrThrow({ where: { name: BRAND }, include: { assignments: true } });
    expect(brand.assignments.some((a) => a.legalEntityId === state.entityId && a.effectiveTo === null)).toBe(true);
  });

  test("3. creates a registration", async ({ page }) => {
    await page.goto("/admin/accounting/registrations");
    const form = formWith(page, "Add registration");
    await form.locator('[name="registrationType"]').fill(`${RUN} Certificate of formation`);
    await form.locator('[name="jurisdiction"]').fill("New Jersey");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.getByRole("button", { name: "Add registration" }).click();
    await expectFlash(page, /registration/i);
    const registration = await prisma.businessRegistration.findFirstOrThrow({ where: { registrationType: `${RUN} Certificate of formation` } });
    state.registrationId = registration.id;
    expect(registration.status).not.toBe("ACTIVE");
  });

  test("4. uploads supporting evidence and releases it from quarantine", async ({ page }) => {
    await page.goto("/admin/accounting/documents");
    const form = formWith(page, "Upload");
    await form.locator('input[name="file"]').setInputFiles({ name: `${RUN}-formation.pdf`, mimeType: "application/pdf", buffer: PDF });
    await form.locator('input[name="title"]').fill(`${RUN} formation evidence`);
    await form.locator('select[name="category"]').selectOption("GOVERNMENT_REGISTRATIONS");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await selectByLabel(form, "registrationId", `${RUN} Certificate of formation`);
    await form.getByRole("button", { name: "Upload", exact: true }).click();
    await expectFlash(page, /malware scan|quarantine/i);

    const doc = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} formation evidence` } });
    state.documentId = doc.id;
    expect(doc.registrationId).toBe(state.registrationId);
    expect(["AVAILABLE", "QUARANTINED"]).toContain(doc.storageStatus);
    if (doc.storageStatus === "QUARANTINED") {
      const quarantinedDownload = await page.request.get(`/api/admin/accounting/documents/${doc.id}/download`);
      expect(quarantinedDownload.status()).toBe(409);
      const quarantinedPreview = await page.request.get(`/api/admin/accounting/documents/${doc.id}/download?preview=1`);
      expect(quarantinedPreview.status()).toBe(409);
      await page.locator("tr").filter({ hasText: `${RUN} formation evidence` }).getByRole("button", { name: "Scan again" }).click();
      await expectFlash(page, /scan|quarantine/i);
    }
    const released = await prisma.businessDocument.findUniqueOrThrow({ where: { id: doc.id } });
    expect(released.storageStatus).toBe("AVAILABLE");

    const download = await page.request.get(`/api/admin/accounting/documents/${doc.id}/download`);
    expect(download.status()).toBe(200);
    expect(Buffer.from(await download.body()).equals(PDF)).toBe(true);

    const otherForm = formWith(page, "Upload");
    await otherForm.locator('input[name="file"]').setInputFiles({ name: `${RUN}-other.pdf`, mimeType: "application/pdf", buffer: PDF });
    await otherForm.locator('input[name="title"]').fill(`${RUN} other entity document`);
    await otherForm.locator('select[name="category"]').selectOption("ACCOUNTING");
    await selectByLabel(otherForm, "legalEntityId", OTHER_ENTITY);
    await otherForm.getByRole("button", { name: "Upload", exact: true }).click();
    // The first upload's flash can still be visible, so wait for the record itself.
    await expect
      .poll(() => prisma.businessDocument.count({ where: { title: `${RUN} other entity document` } }), { timeout: 20_000 })
      .toBe(1);
    await expectFlash(page, /malware scan|quarantine/i);
    const otherPending = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} other entity document` } });
    if (otherPending.storageStatus === "QUARANTINED") {
      await page.locator("tr").filter({ hasText: `${RUN} other entity document` }).getByRole("button", { name: "Scan again" }).click();
      await expectFlash(page, /scan|quarantine/i);
    }
    const other = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} other entity document` } });
    expect(other.storageStatus).toBe("AVAILABLE");
    expect(other.legalEntityId).toBe(state.otherEntityId);
    state.otherDocumentId = other.id;

    const restrictedBrand = await prisma.businessBrand.create({ data: { name: RESTRICTED_BRAND, slug: `${RUN}-restricted-brand` } });
    await prisma.businessBrandAssignment.create({ data: { brandId: restrictedBrand.id, legalEntityId: state.entityId!, effectiveFrom: new Date("2025-01-01T00:00:00Z") } });
    const brandDoc = await prisma.businessDocument.findFirstOrThrow({ where: { id: doc.id } });
    const restricted = await prisma.businessDocument.create({
      data: {
        title: `${RUN} restricted brand document`,
        category: "ACCOUNTING",
        fileName: `${RUN}-restricted-brand.pdf`,
        storageKey: `accounting/business-documents/documents/${RUN}-restricted-brand.pdf`,
        mimeType: "application/pdf",
        sizeBytes: PDF.length,
        sha256: brandDoc.sha256,
        storageStatus: "AVAILABLE",
        legalEntityId: state.entityId,
        brandId: restrictedBrand.id,
      },
    });
    state.restrictedBrandDocumentId = restricted.id;
    const personal = await prisma.businessDocument.create({
      data: {
        title: `${RUN} personal tax document`,
        category: "PERSONAL_TAX",
        fileName: `${RUN}-personal-tax.pdf`,
        storageKey: `accounting/business-documents/documents/${RUN}-personal-tax.pdf`,
        mimeType: "application/pdf",
        sizeBytes: PDF.length,
        sha256: brandDoc.sha256,
        storageStatus: "AVAILABLE",
        legalEntityId: state.entityId,
        restricted: true,
        sharedWithAccountant: false,
        taxYear: 2025,
      },
    });
    state.personalTaxDocumentId = personal.id;
    const held = await prisma.businessDocument.create({
      data: {
        title: `${RUN} quarantined document`,
        category: "ACCOUNTING",
        fileName: `${RUN}-quarantined.pdf`,
        storageKey: `accounting/business-documents/quarantine/${RUN}-quarantined.pdf`,
        mimeType: "application/pdf",
        sizeBytes: PDF.length,
        sha256: brandDoc.sha256,
        storageStatus: "QUARANTINED",
        quarantineReason: "Held in quarantine until a malware scan completes.",
        legalEntityId: state.entityId,
      },
    });
    state.quarantinedDocumentId = held.id;
    await prisma.businessDocument.update({ where: { id: doc.id }, data: { taxYear: 2025 } });
  });

  test("5. updates registration status with evidence and owner confirmation", async ({ page }) => {
    await page.goto(`/admin/accounting/registrations?edit=${state.registrationId}`);
    const form = formWith(page, "Save registration");
    await form.locator('select[name="status"]').selectOption("ACTIVE");
    await form.locator('input[name="verified"]').check();
    await form.locator('input[name="ownerConfirmed"]').check();
    await form.getByRole("button", { name: "Save registration" }).click();
    await expectFlash(page, /registration|updated|saved/i);
    const registration = await prisma.businessRegistration.findUniqueOrThrow({ where: { id: state.registrationId } });
    expect(registration.status).toBe("ACTIVE");
    expect(registration.verified).toBe(true);
  });

  test("6. creates a compliance obligation", async ({ page }) => {
    await page.goto("/admin/accounting/compliance");
    const form = formWith(page, "Save obligation");
    await form.locator('[name="title"]').fill(`${RUN} annual report`);
    await form.locator('select[name="obligationType"]').selectOption("Annual report");
    await form.locator('[name="dueDate"]').fill("2027-04-15");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.getByRole("button", { name: "Save obligation" }).click();
    await expectFlash(page, /obligation|saved/i);
    await expect(page.getByText(`${RUN} annual report`).first()).toBeVisible();
    expect(await prisma.complianceObligation.count({ where: { title: `${RUN} annual report`, legalEntityId: state.entityId } })).toBe(1);
  });

  test("7. creates a financial account", async ({ page }) => {
    await page.goto("/admin/accounting/accounts");
    const form = formWith(page, "Save account");
    await form.locator('[name="nickname"]').fill(`${RUN} checking`);
    await form.locator('[name="identifier"]').fill("000012345678");
    await form.locator('select[name="accountType"]').selectOption("BUSINESS_CHECKING");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.getByRole("button", { name: "Save account" }).click();
    await expectFlash(page, /account|saved/i);
    const account = await prisma.financialAccount.findFirstOrThrow({ where: { nickname: `${RUN} checking` } });
    expect(account.maskedIdentifier).not.toContain("000012345678");
    expect(account.maskedIdentifier).toContain("5678");
  });

  test("8. imports historical transactions", async ({ page }) => {
    await page.goto("/admin/accounting/transactions");
    const form = formWith(page, "Upload source file");
    const csv = ["Date,Description,Amount,Type", `2024-03-04,${RUN} historical software,-42.50,EXPENSE`, `2024-03-06,${RUN} historical deposit,300.00,INCOME`].join("\n");
    await form.locator('input[name="file"]').setInputFiles({ name: `${RUN}-history.csv`, mimeType: "text/csv", buffer: Buffer.from(csv) });
    await selectByLabel(form, "financialAccountId", `${RUN} checking`);
    await selectByLabel(form, "ownershipContext", /personal/i);
    await selectByLabel(form, "brandId", BRAND);
    await form.getByRole("button", { name: "Upload source file" }).click();
    await page.waitForURL(/\/admin\/accounting\/transactions\/import\//);

    const preview = formWith(page, "Preview normalized records");
    await preview.locator('select[name="map_date"]').selectOption("Date");
    await preview.locator('select[name="map_description"]').selectOption("Description");
    await preview.locator('select[name="map_amount"]').selectOption("Amount");
    await preview.locator('select[name="map_type"]').selectOption("Type");
    await preview.getByRole("button", { name: "Preview normalized records" }).click();
    await expect(page.getByText(`${RUN} historical software`).first()).toBeVisible();

    const confirm = formWith(page, "Confirm import");
    await confirm.locator('select[name="ownershipContext"]').selectOption("PERSONAL_HISTORICAL");
    await confirm.getByRole("button", { name: "Confirm import" }).click();
    await expectFlash(page, /Imported 2/i);
    const rows = await prisma.accountingTransaction.findMany({ where: { counterparty: { startsWith: RUN } } });
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.legalEntityId === null && r.ownershipContext === "PERSONAL_HISTORICAL")).toBe(true);
  });

  test("9. reviews and categorizes expenses", async ({ page }) => {
    await page.goto("/admin/accounting/expenses");
    const category = formWith(page, "Add category");
    await category.locator('input[name="name"]').fill(`${RUN} software`);
    await category.getByRole("button", { name: "Add category" }).click();
    await expectFlash(page, /category/i);

    const tx = await prisma.accountingTransaction.create({
      data: {
        transactionDate: new Date("2025-05-05T00:00:00Z"),
        amount: "64.20",
        type: "EXPENSE",
        legalEntityId: state.entityId,
        counterparty: `${RUN} entity expense`,
        ownershipContext: "ENTITY",
      },
    });
    state.transactionId = tx.id;

    await page.goto(`/admin/accounting/transactions?q=${encodeURIComponent(`${RUN} entity expense`)}`);
    const row = page.locator("tr").filter({ hasText: `${RUN} entity expense` });
    const review = row.locator("form").filter({ has: page.getByRole("button", { name: "Save review" }) });
    await review.locator('select[name="reviewStatus"]').selectOption("REVIEWED");
    await selectByLabel(review, "categoryId", `${RUN} software`);
    await review.getByRole("button", { name: "Save review" }).click();
    await expectFlash(page, /review/i);
    const saved = await prisma.accountingTransaction.findUniqueOrThrow({ where: { id: tx.id }, include: { category: true } });
    expect(saved.reviewStatus).toBe("REVIEWED");
    expect(saved.category?.name).toBe(`${RUN} software`);
  });

  test("10. adds equipment assets", async ({ page }) => {
    await page.goto("/admin/accounting/assets");
    const form = formWith(page, "Save asset");
    await form.locator('[name="name"]').fill(`${RUN} camera body`);
    await form.locator('select[name="assetType"]').selectOption("Camera");
    await form.locator('[name="purchaseDate"]').fill("2025-05-10");
    await form.locator('[name="purchasePrice"]').fill("1299.00");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.getByRole("button", { name: "Save asset" }).click();
    await expectFlash(page, /asset|saved/i);
    const asset = await prisma.businessAsset.findFirstOrThrow({ where: { name: `${RUN} camera body` } });
    expect(asset.purchasePrice?.toFixed(2)).toBe("1299.00");
    expect(asset.depreciationReviewStatus).toBe("NOT_REVIEWED");
  });

  test("11. attaches a supporting receipt", async ({ page }) => {
    await page.goto("/admin/accounting/documents");
    const form = formWith(page, "Upload");
    await form.locator('input[name="file"]').setInputFiles({
      name: `${RUN}-receipt.png`,
      mimeType: "image/png",
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
    });
    await form.locator('input[name="title"]').fill(`${RUN} receipt`);
    await form.locator('select[name="category"]').selectOption("ACCOUNTING");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await selectByLabel(form, "transactionId", `${RUN} entity expense`);
    await form.getByRole("button", { name: "Upload", exact: true }).click();
    await expectFlash(page, /malware scan|quarantine/i);
    const receipt = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} receipt` } });
    expect(receipt.transactionId).toBe(state.transactionId);
    if (receipt.storageStatus === "QUARANTINED") {
      await page.locator("tr").filter({ hasText: `${RUN} receipt` }).getByRole("button", { name: "Scan again" }).click();
      await expectFlash(page, /scan|quarantine/i);
    }
    expect((await prisma.businessDocument.findUniqueOrThrow({ where: { id: receipt.id } })).storageStatus).toBe("AVAILABLE");
  });

  test("12. opens a tax-year workspace", async ({ page }) => {
    await page.goto("/admin/accounting/taxes");
    const form = formWith(page, "Save tax year");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.locator('[name="taxYear"]').fill("2025");
    await form.locator('select[name="status"]').selectOption("COLLECTING_DOCUMENTS");
    await form.getByRole("button", { name: "Save tax year" }).click();
    await expectFlash(page, /tax year|saved/i);
    const workspace = await prisma.taxYearWorkspace.findFirstOrThrow({ where: { legalEntityId: state.entityId, taxYear: 2025 } });
    expect(workspace.status).toBe("COLLECTING_DOCUMENTS");
    await page.goto(`/admin/accounting/taxes?entity=${state.entityId}&year=2025`);
    await expect(page.getByText("2025").first()).toBeVisible();
  });

  test("13. generates an accountant export and creates a synthetic invitation", async ({ page }) => {
    await page.goto("/admin/accounting/reports");
    const form = formWith(page, "Generate package");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.locator('input[name="taxYear"]').fill("2025");
    await form.getByRole("button", { name: "Generate package" }).click();
    await expectFlash(page, /package generated/i);
    const link = page.getByRole("link", { name: "Download ZIP" });
    await expect(link).toBeVisible();
    const href = await link.getAttribute("href");
    const download = await page.request.get(href!);
    expect(download.status()).toBe(200);
    expect(download.headers()["content-type"]).toContain("application/zip");

    await page.goto("/admin/accounting/accountant");
    const invite = formWith(page, "Create invitation");
    await invite.locator('input[name="email"]').fill(ACCOUNTANT_EMAIL);
    await invite.locator(`input[name="legalEntityIds"][value="${state.entityId}"]`).check();
    const allowedBrand = await prisma.businessBrand.findFirstOrThrow({ where: { name: BRAND } });
    await invite.locator(`input[name="brandIds"][value="${allowedBrand.id}"]`).check();
    await invite.getByRole("button", { name: "Create invitation" }).click();
    const code = page.locator("code").filter({ hasText: "/accountant/invite/" });
    await expect(code).toBeVisible();
    state.invitationPath = (await code.textContent())!.trim();
  });
});

async function accountantLogin(page: Page, code?: string) {
  await page.goto("/accountant/login", { waitUntil: "networkidle" });
  await page.locator("#email").fill(ACCOUNTANT_EMAIL);
  await page.locator("#password").fill(ACCOUNTANT_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  if (code !== undefined) {
    await expect(page.locator("#totp")).toBeVisible();
    await page.locator("#totp").fill(code);
    await page.getByRole("button", { name: "Sign in" }).click();
  }
}

const ACCOUNTANT_STATE = "/tmp/ba-e2e-accountant-state.json";

async function newAccountantPage(browser: Browser, storageState?: string) {
  const context = await browser.newContext(storageState ? { storageState } : {});
  return { context, page: await context.newPage() };
}

test.describe("Accountant workflow with an accountant session", () => {
  test("1. accepts a synthetic invitation", async ({ browser }) => {
    const { context, page } = await newAccountantPage(browser);
    await page.goto(state.invitationPath!);
    await expect(page.getByText(ACCOUNTANT_EMAIL)).toBeVisible();
    await page.locator('input[name="password"]').fill(ACCOUNTANT_PASSWORD);
    await page.locator('input[name="confirm"]').fill(ACCOUNTANT_PASSWORD);
    await page.getByRole("button", { name: "Create accountant account" }).click();
    await page.waitForURL(/\/accountant\/login/);

    await page.goto(state.invitationPath!);
    await expect(page.getByText("This invitation has already been used.")).toBeVisible();
    const accessRow = await prisma.accountantAccess.findUniqueOrThrow({ where: { email: ACCOUNTANT_EMAIL }, include: { permissions: true } });
    expect(accessRow.permissions?.canAddAccountingNotes).toBe(false);
    expect(accessRow.permissions?.canUploadReceipts).toBe(false);
    await context.close();
  });

  test("2. configures authenticator access", async ({ browser }) => {
    const { context, page } = await newAccountantPage(browser);
    await accountantLogin(page);
    await page.waitForURL(/\/accountant$/);
    await page.goto("/accountant/settings");
    await expect(page.getByText("Accountant login")).toBeVisible();
    await page.getByRole("button", { name: "Set up authenticator" }).click();
    const secret = (await page.locator("p.font-mono").textContent())!.trim();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    state.totpSecret = secret;
    await page.locator('form:has(button:text-is("Enable")) input[name="code"]').fill(totpCode(secret, Date.now() - 30_000));
    await page.getByRole("button", { name: "Enable", exact: true }).click();
    await expectFlash(page, /enabled/i);
    const stored = await prisma.accountantAccess.findUniqueOrThrow({ where: { email: ACCOUNTANT_EMAIL } });
    expect(stored.totpEnabled).toBe(true);
    expect(stored.totpSecret?.startsWith("enc:v1:")).toBe(true);
    await context.close();
  });

  test("3. signs in using an accountant identity and authenticator code", async ({ browser }) => {
    const { context, page } = await newAccountantPage(browser);
    await accountantLogin(page);
    await expect(page.locator("#totp")).toBeVisible();
    const valid = [ -1, 0, 1 ].map((offset) => totpCode(state.totpSecret!, Date.now() + offset * 30_000));
    await page.locator("#totp").fill(valid.includes("000000") ? "111111" : "000000");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid authenticator code.")).toBeVisible();

    const loginCode = totpCode(state.totpSecret!);
    await page.locator("#totp").fill(loginCode);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/accountant$/);

    const replayContext = await browser.newContext();
    const replay = await replayContext.request.post("/api/accountant/login", {
      data: { email: ACCOUNTANT_EMAIL, password: ACCOUNTANT_PASSWORD, totp: loginCode },
    });
    expect(replay.status()).toBe(401);
    expect(replay.headers()["set-cookie"] ?? "").not.toContain("accountant_session=");
    await replayContext.close();
    const cookies = await context.cookies();
    expect(cookies.some((c) => c.name === "accountant_session" && c.httpOnly)).toBe(true);
    expect(cookies.some((c) => c.name === "admin_access")).toBe(false);
    await page.goto("/accountant/settings");
    await expect(page.getByText(ACCOUNTANT_EMAIL).first()).toBeVisible();
    await expect(page.getByText("Accountant login")).toBeVisible();
    await context.storageState({ path: ACCOUNTANT_STATE });
    await context.close();
  });

  test("4. views only authorized records", async ({ browser }) => {
    const { context, page } = await newAccountantPage(browser, ACCOUNTANT_STATE);
    await page.goto("/accountant");
    await expect(page).toHaveURL(/\/accountant$/);
    await page.goto("/accountant/documents");
    await expect(page.getByText(`${RUN} formation evidence`).first()).toBeVisible();
    await expect(page.getByText(`${RUN} other entity document`)).toHaveCount(0);
    await expect(page.getByText("Accountant uploads stay disabled unless malware scanning is available.")).toBeVisible();
    await expect(page.getByText(`${RUN} restricted brand document`)).toHaveCount(0);
    await expect(page.getByText(`${RUN} personal tax document`)).toHaveCount(0);
    await expect(page.getByText(`${RUN} quarantined document`)).toHaveCount(0);
    await page.goto("/accountant/registrations");
    await expect(page.getByText(`${RUN} Certificate of formation`).first()).toBeVisible();
    await page.goto("/accountant/transactions");
    await expect(page.getByRole("heading", { name: "Transactions" })).toBeVisible();
    await expect(page.getByText(`${RUN} entity expense`).first()).toBeVisible();
    const workspace = await prisma.taxYearWorkspace.findFirstOrThrow({ where: { legalEntityId: state.entityId, taxYear: 2025 } });
    state.taxWorkspaceId = workspace.id;
    await page.goto(`/accountant/taxes?id=${workspace.id}`);
    await expect(page.getByText(`${RUN} formation evidence`).first()).toBeVisible();
    await expect(page.getByText(`${RUN} personal tax document`)).toHaveCount(0);
    await page.goto("/accountant");
    await expect(page.getByText(ENTITY).first()).toBeVisible();
    await expect(page.getByText(OTHER_ENTITY)).toHaveCount(0);
    await page.goto("/accountant/packages");
    const entityOptions = await page.locator('select[name="legalEntityId"] option').allTextContents();
    expect(entityOptions.some((o) => o.includes(ENTITY))).toBe(true);
    expect(entityOptions.some((o) => o.includes(OTHER_ENTITY))).toBe(false);
    await context.close();
  });

  test("5. requests missing documentation", async ({ browser }) => {
    const { context, page } = await newAccountantPage(browser, ACCOUNTANT_STATE);
    await page.goto("/accountant");
    await expect(page).toHaveURL(/\/accountant$/);
    await page.goto("/accountant/requests");
    const form = formWith(page, "Submit request");
    await form.locator('select[name="requestType"]').selectOption("MISSING_RECEIPT");
    await form.locator('input[name="title"]').fill(`${RUN} missing receipt request`);
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.locator('textarea[name="requestedInformation"]').fill("Please provide the receipt for the synthetic expense.");
    await form.getByRole("button", { name: "Submit request" }).click();
    await expectFlash(page, /request/i);
    await expect(page.getByText(`${RUN} missing receipt request`).first()).toBeVisible();
    const request = await prisma.accountantRequest.findFirstOrThrow({ where: { title: `${RUN} missing receipt request` } });
    expect(request.legalEntityId).toBe(state.entityId);
    state.requestId = request.id;
    await context.close();

    const ownerContext = await browser.newContext({ storageState: OWNER_STATE });
    const owner = await ownerContext.newPage();
    await owner.goto("/admin/accounting/accountant");
    const requestCard = owner.locator("div, article, section").filter({ has: owner.getByText(`${RUN} missing receipt request`, { exact: true }) }).filter({ has: owner.getByRole("button", { name: "Update", exact: true }) }).last();
    await requestCard.locator('input[name="body"]').fill(`${RUN} owner response with synthetic receipt details`);
    await requestCard.locator('select[name="status"]').selectOption("RESOLVED");
    await requestCard.getByRole("button", { name: "Update", exact: true }).click();
    await expectFlash(owner, /updated|request|response/i);
    await ownerContext.close();

    const review = await newAccountantPage(browser, ACCOUNTANT_STATE);
    await review.page.goto("/accountant/requests");
    await expect(review.page.getByText(`${RUN} owner response with synthetic receipt details`).first()).toBeVisible();
    await review.context.close();
    expect((await prisma.accountantRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe("RESOLVED");
  });

  test("6. downloads an authorized package", async ({ browser }) => {
    const { context, page } = await newAccountantPage(browser, ACCOUNTANT_STATE);
    await page.goto("/accountant");
    await expect(page).toHaveURL(/\/accountant$/);
    await page.goto("/accountant/packages");
    const form = formWith(page, "Generate package");
    await selectByLabel(form, "legalEntityId", ENTITY);
    await form.getByRole("button", { name: "Generate package" }).click();
    await expectFlash(page, /package generated/i);
    const link = page.getByRole("link", { name: "Download ZIP" });
    await expect(link).toBeVisible();
    state.packageHref = (await link.getAttribute("href"))!;
    const download = await page.request.get(state.packageHref);
    expect(download.status()).toBe(200);
    expect(download.headers()["content-type"]).toContain("application/zip");
    expect(Buffer.from(await download.body()).subarray(0, 2).toString()).toBe("PK");
    await context.close();
  });

  test("7. attempts unauthorized entity access", async ({ browser }) => {
    const { context, page } = await newAccountantPage(browser, ACCOUNTANT_STATE);
    await page.goto("/accountant");
    await expect(page).toHaveURL(/\/accountant$/);
    const otherDoc = await page.request.get(`/api/accountant/business-documents/${state.otherDocumentId}/download`);
    expect(otherDoc.status()).toBe(404);
    const allowedDoc = await page.request.get(`/api/accountant/business-documents/${state.documentId}/download`);
    expect(allowedDoc.status()).toBe(200);

    await page.goto("/accountant/requests");
    const form = formWith(page, "Submit request");
    await form.locator('select[name="requestType"]').selectOption("TAX_CLARIFICATION");
    await form.locator('input[name="title"]').fill(`${RUN} unauthorized request`);
    await form.locator('textarea[name="requestedInformation"]').fill("Synthetic request outside granted scope.");
    await form.locator('select[name="legalEntityId"]').evaluate((el, value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = "Injected entity";
      el.appendChild(option);
      (el as HTMLSelectElement).value = value;
    }, state.otherEntityId!);
    await form.getByRole("button", { name: "Submit request" }).click();
    await expectFlash(page, /outside your access/i);
    expect(await prisma.accountantRequest.count({ where: { title: `${RUN} unauthorized request` } })).toBe(0);

    const ownerPage = await page.request.get("/api/admin/accounting/documents/" + state.documentId + "/download");
    expect([401, 403]).toContain(ownerPage.status());

    for (const id of [state.restrictedBrandDocumentId, state.personalTaxDocumentId, state.quarantinedDocumentId]) {
      const denied = await page.request.get(`/api/accountant/business-documents/${id}/download`);
      expect([404, 409]).toContain(denied.status());
    }
    const otherKey = (await prisma.businessDocument.findUniqueOrThrow({ where: { id: state.otherDocumentId } })).storageKey;
    const quarantinedKey = (await prisma.businessDocument.findUniqueOrThrow({ where: { id: state.quarantinedDocumentId } })).storageKey;
    for (const key of [otherKey, quarantinedKey]) {
      const denied = await page.request.get(`/api/accountant/download?key=${encodeURIComponent(key)}`);
      expect(denied.status()).toBe(404);
    }
    const publicMedia = await page.request.get(`/api/media/public?key=${encodeURIComponent(quarantinedKey)}`);
    expect(publicMedia.status()).toBe(400);

    const mutation = await page.request.patch(`/api/accountant/expenses/${state.transactionId}`, { data: { category: "changed by accountant" } });
    expect([401, 403, 404]).toContain(mutation.status());
    const createExpense = await page.request.post("/api/accountant/expenses", { data: { title: `${RUN} accountant expense`, amount: "1.00" } });
    expect([400, 401, 403]).toContain(createExpense.status());
    const note = await page.request.post("/api/accountant/notes", { data: { body: `${RUN} unauthorized note` } });
    expect([400, 401, 403]).toContain(note.status());
    const receiptUpload = await page.request.post("/api/accountant/receipts/upload-url", {
      data: { fileName: `${RUN}.pdf`, contentType: "application/pdf", size: PDF.length },
    });
    expect([401, 403]).toContain(receiptUpload.status());
    const adminMutation = await page.request.post("/api/admin/accountant-access", { data: { email: `${RUN}-intruder@example.test` } });
    expect([401, 403]).toContain(adminMutation.status());

    const unchanged = await prisma.accountingTransaction.findUniqueOrThrow({ where: { id: state.transactionId } });
    expect(unchanged.amount.toFixed(2)).toBe("64.20");
    await context.close();
  });

  test("8. rejects expired invitations", async ({ browser }) => {
    const token = randomBytes(32).toString("base64url");
    const email = `${RUN}-expired@example.test`;
    await prisma.accountantInvitation.create({
      data: {
        email,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        legalEntityIds: [state.entityId!],
        brandIds: [],
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const { context, page } = await newAccountantPage(browser);
    await page.goto(`/accountant/invite/${token}`);
    await expect(page.getByText("This invitation has expired.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create accountant account" })).toHaveCount(0);
    expect(await prisma.accountantAccess.count({ where: { email } })).toBe(0);
    await context.close();
  });

  test("9. confirms revocation ends access", async ({ browser }) => {
    const accountant = await newAccountantPage(browser, ACCOUNTANT_STATE);
    await accountant.page.goto("/accountant");
    await expect(accountant.page).toHaveURL(/\/accountant$/);
    expect((await accountant.page.request.get(`/api/accountant/business-documents/${state.documentId}/download`)).status()).toBe(200);

    const ownerContext = await browser.newContext({ storageState: OWNER_STATE });
    const owner = await ownerContext.newPage();
    await owner.goto("/admin/accounting/accountant");
    const row = owner.locator("details").filter({ hasText: ACCOUNTANT_EMAIL });
    await row.locator("summary").click();
    await row.getByRole("button", { name: "Revoke access" }).click();
    await expectFlash(owner, /revoked/i);

    const afterRevoke = await accountant.page.request.get(`/api/accountant/business-documents/${state.documentId}/download`);
    expect(afterRevoke.status()).toBe(401);
    const packageAfter = await accountant.page.request.get(state.packageHref!);
    expect(packageAfter.status()).toBe(401);
    await accountant.page.goto("/accountant/documents");
    await accountant.page.waitForURL(/\/accountant\/login/);

    const stored = await prisma.accountantAccess.findUniqueOrThrow({ where: { email: ACCOUNTANT_EMAIL } });
    expect(stored.isActive).toBe(false);
    expect(stored.revokedAt).not.toBeNull();

    const loginContext = await browser.newContext();
    const loginPage = await loginContext.newPage();
    await accountantLogin(loginPage);
    await expect(loginPage.getByText("Account is disabled.")).toBeVisible();
    expect((await loginContext.cookies()).some((c) => c.name === "accountant_session")).toBe(false);
    await loginContext.close();
    await ownerContext.close();
    await accountant.context.close();
  });

  test("10. rejects expired accountant sessions", async ({ browser }) => {
    const access = await prisma.accountantAccess.findUniqueOrThrow({ where: { email: ACCOUNTANT_EMAIL } });
    const expiredToken = await new SignJWT({ sv: access.sessionVersion })
      .setSubject(access.id)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 9 * 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(new TextEncoder().encode(process.env.ACCOUNTANT_SESSION_SECRET));
    const context = await browser.newContext();
    await context.addCookies([{ name: "accountant_session", value: expiredToken, domain: "127.0.0.1", path: "/" }]);
    const page = await context.newPage();
    await page.goto("/accountant/documents");
    await expect(page).toHaveURL(/\/accountant\/login/);
    expect((await page.request.get(`/api/accountant/business-documents/${state.documentId}/download`)).status()).toBe(401);
    await context.close();
  });

  test("11. enforces accountant login rate limiting", async ({ browser }) => {
    await resetLocalLoginCounters();
    const context = await browser.newContext();
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      const response = await context.request.post("/api/accountant/login", {
        data: { email: `${RUN}-unknown@example.test`, password: "incorrect-password-123" },
      });
      statuses.push(response.status());
    }
    expect(statuses.slice(0, 8).every((status) => status === 401)).toBe(true);
    expect(statuses.slice(8)).toEqual([429, 429]);
    const bucket = await prisma.rateLimitBucket.findFirst({ where: { key: { startsWith: "accountant-login:" } }, orderBy: { count: "desc" } });
    expect(bucket?.count ?? 0).toBeGreaterThanOrEqual(8);
    await context.close();
    await resetLocalLoginCounters();
  });
});

test.describe("Anonymous access", () => {
  test("redirects anonymous visitors away from owner and accountant pages", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/admin/accounting");
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/accountant/requests");
    await expect(page).toHaveURL(/\/accountant\/login/);
    const download = await page.request.get(`/api/accountant/business-documents/${state.documentId}/download`);
    expect(download.status()).toBe(401);
    const localFile = await page.request.get("/.business-accounting-storage/accounting/business-documents/quarantine/");
    expect(localFile.status()).toBe(404);
    for (const route of [
      "/api/accountant/transactions",
      "/api/accountant/invoices",
      "/api/accountant/payments",
      "/api/accountant/expenses",
      "/api/accountant/documents",
      "/api/accountant/export/transactions",
      `/api/accountant/business-exports/${state.packageHref?.split("/").pop() ?? "missing"}`,
      `/api/admin/accounting/documents/${state.documentId}/download`,
      `/api/admin/accounting/exports/${state.packageHref?.split("/").pop() ?? "missing"}`,
    ]) {
      const response = await page.request.get(route);
      expect([401, 403, 404], route).toContain(response.status());
      expect(response.headers()["content-type"] ?? "", route).not.toContain("application/zip");
      expect(response.headers()["content-type"] ?? "", route).not.toContain("application/pdf");
    }
    for (const route of ["/accountant", "/accountant/documents", "/accountant/packages", "/accountant/transactions", "/admin/accounting/documents"]) {
      await page.goto(route);
      await expect(page, route).toHaveURL(/\/(admin|accountant)\/login/);
    }
    await context.close();
  });

  test("denies client-style sessions access to accounting records", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addCookies([
      { name: "client_session", value: "synthetic-client-token", domain: "127.0.0.1", path: "/" },
      { name: "bl_client", value: "synthetic-client-token", domain: "127.0.0.1", path: "/" },
      { name: "gallery_access", value: "synthetic", domain: "127.0.0.1", path: "/" },
    ]);
    const page = await context.newPage();
    await page.goto("/accountant/documents");
    await expect(page).toHaveURL(/\/accountant\/login/);
    for (const route of [
      `/api/accountant/business-documents/${state.documentId}/download`,
      "/api/accountant/transactions",
      `/api/admin/accounting/documents/${state.documentId}/download`,
    ]) {
      expect([401, 403], route).toContain((await page.request.get(route)).status());
    }
    await context.close();
  });
});

test.afterAll(async () => {
  const entities = await prisma.legalEntity.findMany({ where: { proposedName: { startsWith: RUN } }, select: { id: true } });
  const entityIds = entities.map((e) => e.id);
  const brands = await prisma.businessBrand.findMany({ where: { name: { startsWith: RUN } }, select: { id: true } });
  const brandIds = brands.map((b) => b.id);
  const accountants = await prisma.accountantAccess.findMany({ where: { email: { startsWith: RUN } }, select: { id: true } });
  const accountantIds = accountants.map((a) => a.id);
  const accounts = await prisma.financialAccount.findMany({ where: { nickname: { startsWith: RUN } }, select: { id: true } });

  await prisma.accountingExportPackage.deleteMany({ where: { OR: [{ legalEntityId: { in: entityIds } }, { generatedByAccountantId: { in: accountantIds } }] } });
  await prisma.businessDocument.deleteMany({ where: { OR: [{ legalEntityId: { in: entityIds } }, { title: { startsWith: RUN } }] } });
  await prisma.businessAsset.deleteMany({ where: { OR: [{ legalEntityId: { in: entityIds } }, { name: { startsWith: RUN } }] } });
  await prisma.accountingTransaction.deleteMany({
    where: { OR: [{ legalEntityId: { in: entityIds } }, { brandId: { in: brandIds } }, { counterparty: { startsWith: RUN } }, { financialAccountId: { in: accounts.map((a) => a.id) } }] },
  });
  await prisma.transactionImportBatch.deleteMany({ where: { fileName: { startsWith: RUN } } });
  await prisma.financialAccount.deleteMany({ where: { id: { in: accounts.map((a) => a.id) } } });
  await prisma.complianceObligation.deleteMany({ where: { OR: [{ legalEntityId: { in: entityIds } }, { title: { startsWith: RUN } }] } });
  await prisma.taxYearWorkspace.deleteMany({ where: { legalEntityId: { in: entityIds } } });
  await prisma.businessRegistrationStatusEvent.deleteMany({ where: { registration: { legalEntityId: { in: entityIds } } } });
  await prisma.businessRegistration.deleteMany({ where: { OR: [{ legalEntityId: { in: entityIds } }, { registrationType: { startsWith: RUN } }] } });
  await prisma.accountantRequest.deleteMany({ where: { OR: [{ legalEntityId: { in: entityIds } }, { title: { startsWith: RUN } }] } });
  await prisma.expenseCategory.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.accountantInvitation.deleteMany({ where: { email: { startsWith: RUN } } });
  await prisma.accountantEntityGrant.deleteMany({ where: { accountantAccessId: { in: accountantIds } } });
  await prisma.accountantPermission.deleteMany({ where: { accountantAccessId: { in: accountantIds } } });
  await prisma.accountantAuditLog.deleteMany({ where: { actorAccountantId: { in: accountantIds } } });
  await prisma.accountantAccess.deleteMany({ where: { id: { in: accountantIds } } });
  await prisma.businessBrandAssignment.deleteMany({ where: { OR: [{ brandId: { in: brandIds } }, { legalEntityId: { in: entityIds } }] } });
  await prisma.businessBrand.deleteMany({ where: { id: { in: brandIds } } });
  await prisma.formationChecklistItem.deleteMany({ where: { legalEntityId: { in: entityIds } } });
  await prisma.businessProfileChange.deleteMany({ where: { legalEntityId: { in: entityIds } } });
  await prisma.businessOwner.deleteMany({ where: { legalEntityId: { in: entityIds } } });
  await prisma.legalEntity.deleteMany({ where: { id: { in: entityIds } } });
  await prisma.$disconnect();
});
