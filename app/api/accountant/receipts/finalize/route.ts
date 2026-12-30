import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertPermission,
  auditAccountantAction,
  getAccountantPortalContextFromRequest,
} from "@/lib/accountant/auth";
import { isAccountingPrivateKey } from "@/lib/accountant/r2-keys";
import { prisma } from "@/lib/prisma";
import { loadAccountantScope, scopeWhere } from "@/lib/business-accounting/access";
import { validateUpload } from "@/lib/business-accounting/file-validation";
import { getPrivateObject } from "@/lib/business-accounting/storage";
import { scanForMalware } from "@/lib/business-accounting/malware-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const MAX_BYTES = 15 * 1024 * 1024;

const Body = z.object({
  key: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(MAX_BYTES),
  studioExpenseId: z.string().optional().nullable(),
});

export async function POST(req: Request) {
  const ctx = await getAccountantPortalContextFromRequest(req);
  if (!ctx) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  if (ctx.kind === "accountant") {
    return NextResponse.json(
      { ok: false, error: "Accountant receipt uploads are disabled because malware scanning is unavailable. Upload a document through Business documents so the owner can review it in quarantine, or ask the owner to upload the receipt." },
      { status: 403 }
    );
  }
  try {
    assertPermission(ctx, "canUploadReceipts");
  } catch (e: unknown) {
    const st = typeof e === "object" && e && "status" in e ? (e as { status: number }).status : 403;
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: st });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid body." }, { status: 400 });
  }

  const kNorm = parsed.data.key.replace(/^\//, "");
  if (!isAccountingPrivateKey(kNorm) || !kNorm.startsWith("accounting/receipts/")) {
    return NextResponse.json({ ok: false, error: "Invalid key." }, { status: 400 });
  }

  const mt = parsed.data.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED.has(mt)) {
    return NextResponse.json({ ok: false, error: "Unsupported file type." }, { status: 400 });
  }

  if (parsed.data.studioExpenseId) {
    const exp = await prisma.studioExpense.findFirst({
      where: {
        AND: [
          { id: parsed.data.studioExpenseId },
          scopeWhere(await loadAccountantScope(ctx), "businessBrandId") as never,
        ],
      },
      select: { id: true },
    });
    if (!exp) {
      return NextResponse.json({ ok: false, error: "Expense not found." }, { status: 404 });
    }
  }

  const duplicate = await prisma.accountingReceipt.findFirst({ where: { r2Key: kNorm }, select: { id: true } });
  if (duplicate) {
    return NextResponse.json({ ok: false, error: "This uploaded file has already been recorded." }, { status: 409 });
  }

  let stored: Buffer;
  try {
    stored = await getPrivateObject(kNorm);
  } catch {
    return NextResponse.json({ ok: false, error: "The uploaded file could not be read from storage." }, { status: 400 });
  }
  const validation = validateUpload({ fileName: parsed.data.fileName, declaredType: mt, bytes: stored });
  if (!validation.ok || stored.length !== parsed.data.sizeBytes || !ALLOWED.has(validation.ok ? validation.mimeType : "")) {
    return NextResponse.json(
      { ok: false, error: validation.ok ? "The stored file does not match the declared upload." : validation.reason },
      { status: 400 }
    );
  }
  const scan = await scanForMalware(stored, parsed.data.fileName);
  if (scan.status !== "clean") {
    return NextResponse.json(
      { ok: false, error: scan.status === "infected" ? "The file failed the malware scan and was not accepted." : "The file could not be cleared by a malware scan and was not accepted." },
      { status: 409 }
    );
  }

  let linkedExpense: { legalEntityId: string | null; businessBrandId: string | null } | null = null;
  if (parsed.data.studioExpenseId) {
    linkedExpense = await prisma.studioExpense.findUnique({
      where: { id: parsed.data.studioExpenseId },
      select: { legalEntityId: true, businessBrandId: true },
    });
  }

  const row = await prisma.accountingReceipt.create({
    data: {
      r2Key: kNorm,
      fileName: parsed.data.fileName,
      mimeType: validation.mimeType,
      sizeBytes: stored.length,
      legalEntityId: linkedExpense?.legalEntityId ?? undefined,
      businessBrandId: linkedExpense?.businessBrandId ?? undefined,
      studioExpenseId: parsed.data.studioExpenseId ?? undefined,
      uploadedByAccountantId: undefined,
    },
    select: { id: true },
  });

  if (parsed.data.studioExpenseId) {
    await prisma.studioExpense.update({
      where: { id: parsed.data.studioExpenseId },
      data: { receiptKey: kNorm, receiptFilename: parsed.data.fileName, receiptContentType: mt },
    });
  }

  await auditAccountantAction({
    ctx,
    action: "accountant.receipt.finalize",
    entityType: "AccountingReceipt",
    entityId: row.id,
    metadata: { key: kNorm, expenseId: parsed.data.studioExpenseId ?? null },
    req,
  });

  return NextResponse.json({ ok: true, receiptId: row.id });
}
