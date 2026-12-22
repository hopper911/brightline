import { expect, test, type Browser, type Page } from "@playwright/test";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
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
} = {};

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
  await page.goto("/admin/login?next=%2Fadmin%2Faccounting");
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
    await expectFlash(page, /quarantine/i);

    const doc = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} formation evidence` } });
    state.documentId = doc.id;
    expect(doc.storageStatus).toBe("QUARANTINED");
    expect(doc.registrationId).toBe(state.registrationId);

    const row = page.locator("tr").filter({ hasText: `${RUN} formation evidence` });
    await row.getByRole("button", { name: "Release from quarantine" }).click();
    await expectFlash(page, /updated/i);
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
    await expectFlash(page, /quarantine/i);
    await page.locator("tr").filter({ hasText: `${RUN} other entity document` }).getByRole("button", { name: "Release from quarantine" }).click();
    await expectFlash(page, /updated/i);
    const other = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} other entity document` } });
    expect(other.storageStatus).toBe("AVAILABLE");
    expect(other.legalEntityId).toBe(state.otherEntityId);
    state.otherDocumentId = other.id;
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
    await expectFlash(page, /quarantine/i);
    const receipt = await prisma.businessDocument.findFirstOrThrow({ where: { title: `${RUN} receipt` } });
    expect(receipt.transactionId).toBe(state.transactionId);
    await page.locator("tr").filter({ hasText: `${RUN} receipt` }).getByRole("button", { name: "Release from quarantine" }).click();
    await expectFlash(page, /updated/i);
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
    await invite.getByRole("button", { name: "Create invitation" }).click();
    const code = page.locator("code").filter({ hasText: "/accountant/invite/" });
    await expect(code).toBeVisible();
    state.invitationPath = (await code.textContent())!.trim();
  });
});

async function accountantLogin(page: Page, code?: string) {
  await page.goto("/accountant/login");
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
    await page.locator('form:has(button:text-is("Enable")) input[name="code"]').fill(totpCode(secret));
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

    await page.locator("#totp").fill(totpCode(state.totpSecret!));
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/accountant$/);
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
    await page.goto("/accountant/registrations");
    await expect(page.getByText(`${RUN} Certificate of formation`).first()).toBeVisible();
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
    await context.close();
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
    await context.close();
  });

  test("8. confirms revocation ends access", async ({ browser }) => {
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
    await ownerContext.close();
    await accountant.context.close();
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
