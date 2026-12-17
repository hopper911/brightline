import { promises as fs } from "node:fs";
import path from "node:path";
import type { PrismaClient, StudioInvoiceStatus } from "@prisma/client";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireWrite, requireRead } from "@/lib/shared/authz/roles";
import {
  notFoundError,
  validationError,
} from "@/lib/shared/errors/app-error";
import { assertInvoiceTransition } from "@/lib/shared/lifecycle/assert-transition";
import { createLogger } from "@/lib/shared/logging/logger";
import {
  generateInvoiceFromProject,
  recalculateInvoiceFinance,
} from "@/lib/studio/invoicing";
import { localStorageRoot } from "@/lib/modules/assets/storage";
import { STUDIO_OS_ASSET_PREFIX } from "@/lib/modules/assets/keys";
import { invoiceBalanceMath } from "./math";
import { publishBusinessEvent } from "@/lib/modules/automation/events/publish";

export { invoiceBalanceMath };

export type FinanceDb = Pick<
  PrismaClient,
  | "studioInvoice"
  | "studioProject"
  | "studioNotification"
  | "domainOutbox"
  | "$transaction"
>;

const TEST_WATERMARK = "TEST — NOT PAYABLE";

async function recordInvoiceActivity(
  db: FinanceDb,
  input: {
    projectId: string | null;
    invoiceId: string;
    eventType: "invoice.created" | "invoice.issued";
    actor: string;
    correlationId?: string;
  }
) {
  const log = createLogger({
    module: "finance.activity",
    correlationId: input.correlationId,
  });
  await db.studioNotification.create({
    data: {
      kind: "invoice.activity",
      title: input.eventType,
      body: `${input.eventType} by ${input.actor}`,
      studioProjectId: input.projectId,
      payload: {
        schemaVersion: 1,
        invoiceId: input.invoiceId,
        projectId: input.projectId,
        eventType: input.eventType,
        actor: input.actor,
        correlationId: input.correlationId ?? null,
        at: new Date().toISOString(),
      },
    },
  });
  log.info(input.eventType, { invoiceId: input.invoiceId });
}

/**
 * Create a DRAFT StudioInvoice from a StudioProject via existing invoicing helpers.
 * Day 7: no Stripe; marks notes as synthetic TEST.
 */
export async function createDraftInvoiceFromProject(
  db: FinanceDb,
  actor: AuthzActor,
  input: { projectId: string; correlationId?: string }
) {
  requireWrite(actor, { type: "invoice" });
  const project = await db.studioProject.findUnique({
    where: { id: input.projectId },
    select: { id: true, clientId: true, title: true },
  });
  if (!project) throw notFoundError("Project not found");
  if (!project.clientId) {
    throw validationError("Project has no client; link a Studio client before invoicing");
  }

  const invoice = await generateInvoiceFromProject(project.id);

  const updated = await db.studioInvoice.update({
    where: { id: invoice.id },
    data: {
      notes: `${invoice.notes ?? ""}\n${TEST_WATERMARK} — Day 7 synthetic`.trim(),
      paymentInstructions: TEST_WATERMARK,
    },
  });

  await recordInvoiceActivity(db, {
    projectId: project.id,
    invoiceId: updated.id,
    eventType: "invoice.created",
    actor: actor.subjectId ?? actor.role,
    correlationId: input.correlationId,
  });

  return updated;
}

/** Flip DRAFT → SENT for TEST labeling only — never creates Stripe sessions. */
export async function issueTestInvoice(
  db: FinanceDb,
  actor: AuthzActor,
  input: { invoiceId: string; correlationId?: string }
) {
  requireWrite(actor, { type: "invoice" });
  const invoice = await db.studioInvoice.findUnique({
    where: { id: input.invoiceId },
  });
  if (!invoice) throw notFoundError("Invoice not found");
  assertInvoiceTransition(invoice.status, "SENT", input.correlationId);

  const updated = await db.studioInvoice.update({
    where: { id: invoice.id },
    data: {
      status: "SENT",
      sentAt: new Date(),
      issuedAt: new Date(),
      notes: `${invoice.notes ?? ""}\nIssued as TEST — NOT PAYABLE`.trim(),
      paymentInstructions: TEST_WATERMARK,
    },
  });

  await recordInvoiceActivity(db, {
    projectId: invoice.projectId,
    invoiceId: updated.id,
    eventType: "invoice.issued",
    actor: actor.subjectId ?? actor.role,
    correlationId: input.correlationId,
  });

  await publishBusinessEvent(db, {
    eventType: "invoice.issued",
    entityType: "StudioInvoice",
    entityId: updated.id,
    idempotencyKey: `invoice.issued:${updated.id}`,
    producingModule: "finance.issue",
    correlationId: input.correlationId,
    payload: {
      projectId: invoice.projectId,
      status: updated.status,
      test: true,
    },
  });

  return updated;
}

export async function getInvoice(
  db: FinanceDb,
  actor: AuthzActor,
  invoiceId: string
) {
  requireRead(actor, { type: "invoice", id: invoiceId });
  const invoice = await db.studioInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      lineItems: { orderBy: { sortOrder: "asc" } },
      client: true,
      project: true,
    },
  });
  if (!invoice) throw notFoundError("Invoice not found");
  return invoice;
}

function money(value: { toString(): string } | number | null | undefined) {
  return Number(value?.toString() ?? 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

/**
 * Write a TEST-watermarked PDF under local studio-os/dev storage (no production Spaces).
 */
export async function writeTestInvoicePdf(
  db: FinanceDb,
  actor: AuthzActor,
  invoiceId: string
) {
  requireWrite(actor, { type: "invoice", id: invoiceId });
  const invoice = await getInvoice(db, actor, invoiceId);

  // Prefer pdfkit; fall back to a minimal PDF if fonts/FS deadlock (errno -11).
  let buffer: Buffer;
  try {
    const PDFDocument = (await import("pdfkit")).default;
    const { pdfToBuffer } = await import("@/lib/delivery/package");
    const doc = new PDFDocument({
      size: "LETTER",
      margin: 54,
      info: { Title: `TEST Invoice ${invoice.invoiceNumber}` },
    });
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#b45309").text(TEST_WATERMARK);
    doc.moveDown(0.5);
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#111111")
      .text("BRIGHTLINE PHOTOGRAPHY", { characterSpacing: 1.8 });
    doc.moveDown(1);
    doc.font("Helvetica-Bold").fontSize(26).text(`Invoice #${invoice.invoiceNumber}`);
    doc.font("Helvetica").fontSize(10).fillColor("#555555").text(invoice.client.companyName);
    doc.text(invoice.project?.title ?? "Bright Line project");
    doc.text(`Status: ${invoice.status}`);
    doc.moveDown(1);
    for (const line of invoice.lineItems) {
      doc.text(
        `${line.name} — ${line.quantity.toString()} ${line.unitLabel} x ${money(line.unitPrice)} = ${money(line.amount)}`
      );
    }
    doc.moveDown(1);
    doc.font("Helvetica-Bold").fillColor("#111111").text(`Total: ${money(invoice.total)}`);
    doc.moveDown(1);
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#b45309").text(TEST_WATERMARK);
    buffer = await pdfToBuffer(doc);
  } catch {
    const lines = [
      TEST_WATERMARK,
      "BRIGHTLINE PHOTOGRAPHY",
      `Invoice #${invoice.invoiceNumber}`,
      invoice.client.companyName,
      invoice.project?.title ?? "Bright Line project",
      `Status: ${invoice.status}`,
      `Total: ${money(invoice.total)}`,
      TEST_WATERMARK,
    ];
    const content = lines.map((l) => `(${l.replace(/[()\\]/g, "")}) Tj T*`).join("\n");
    const stream = `BT /F1 12 Tf 54 720 Td 14 TL\n${content}\nET`;
    const objects = [
      "1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj",
      "2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj",
      "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj",
      `4 0 obj<< /Length ${Buffer.byteLength(stream)} >>stream\n${stream}\nendstream endobj`,
      "5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>endobj",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(Buffer.byteLength(pdf));
      pdf += obj + "\n";
    }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += "0000000000 65535 f \n";
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    buffer = Buffer.from(pdf);
  }
  const key = `${STUDIO_OS_ASSET_PREFIX}invoices/${invoice.id}/test-invoice-${invoice.invoiceNumber}.pdf`;
  const root = path.resolve(localStorageRoot());
  const full = path.resolve(path.join(root, key));
  if (!full.startsWith(root + path.sep)) {
    throw validationError("PDF path escapes storage root");
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buffer);

  return db.studioInvoice.update({
    where: { id: invoice.id },
    data: { pdfStorageKey: key },
  });
}

export async function recalculateInvoice(
  db: FinanceDb,
  actor: AuthzActor,
  invoiceId: string,
  explicitStatus?: StudioInvoiceStatus
) {
  requireWrite(actor, { type: "invoice", id: invoiceId });
  return db.$transaction(async (tx) =>
    recalculateInvoiceFinance(tx, invoiceId, explicitStatus)
  );
}
