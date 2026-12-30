import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { rejectCrossSiteMutation } from "@/lib/admin-request-origin";
import { adminCrmActor } from "@/lib/modules/crm/admin-actor";
import {
  createDraftInvoiceFromProject,
  issueTestInvoice,
  writeTestInvoicePdf,
} from "@/lib/modules/finance";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { projectId } = await context.params;
  const invoices = await prisma.studioInvoice.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      total: true,
      balanceRemaining: true,
      pdfStorageKey: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ ok: true, invoices });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const csrf = rejectCrossSiteMutation(req);
  if (csrf) return csrf;

  const { projectId } = await context.params;
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const action = typeof body.action === "string" ? body.action : "draft";

  try {
    if (action === "issue") {
      const invoiceId = typeof body.invoiceId === "string" ? body.invoiceId : "";
      if (!invoiceId) {
        return NextResponse.json({ ok: false, error: "invoiceId required." }, { status: 400 });
      }
      const invoice = await issueTestInvoice(prisma, adminCrmActor(), {
        invoiceId,
        correlationId:
          typeof body.correlationId === "string" ? body.correlationId : undefined,
      });
      return NextResponse.json({ ok: true, invoice });
    }

    if (action === "pdf") {
      const invoiceId = typeof body.invoiceId === "string" ? body.invoiceId : "";
      if (!invoiceId) {
        return NextResponse.json({ ok: false, error: "invoiceId required." }, { status: 400 });
      }
      const invoice = await writeTestInvoicePdf(prisma, adminCrmActor(), invoiceId);
      return NextResponse.json({ ok: true, invoice });
    }

    const invoice = await createDraftInvoiceFromProject(prisma, adminCrmActor(), {
      projectId,
      correlationId:
        typeof body.correlationId === "string" ? body.correlationId : undefined,
    });
    return NextResponse.json({ ok: true, invoice });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    console.error("invoice action failed", err);
    const message = err instanceof Error ? err.message : "Invoice action failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
