import { NextResponse } from "next/server";
import { assertPermission, auditAccountantAction, getAccountantPortalContextFromRequest } from "@/lib/accountant/auth";
import { isAccountingPrivateKey } from "@/lib/accountant/r2-keys";
import { prisma } from "@/lib/prisma";
import { getPrivateObject, signedPrivateDownload, usesLocalStorage } from "@/lib/business-accounting/storage";
import { loadAccountantScope, scopeAllowsRecord } from "@/lib/business-accounting/access";
import { documentVisibleToScope } from "@/lib/business-accounting/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function keyBelongsToAuthorizedRecord(
  key: string,
  ctx: NonNullable<Awaited<ReturnType<typeof getAccountantPortalContextFromRequest>>>
): Promise<boolean> {
  const scope = await loadAccountantScope(ctx);

  const [receipt, document, expense, invoice, businessDocument, version] = await Promise.all([
    prisma.accountingReceipt.findFirst({
      where: { r2Key: key },
      select: {
        legalEntityId: true,
        businessBrandId: true,
        studioExpense: { select: { legalEntityId: true, businessBrandId: true } },
      },
    }),
    prisma.accountingDocument.findFirst({
      where: { r2Key: key },
      select: { legalEntityId: true, businessBrandId: true, generatedByAccountantId: true },
    }),
    prisma.studioExpense.findFirst({
      where: { receiptKey: key },
      select: { legalEntityId: true, businessBrandId: true },
    }),
    prisma.studioInvoice.findFirst({
      where: { pdfStorageKey: key },
      select: { legalEntityId: true, businessBrandId: true },
    }),
    prisma.businessDocument.findFirst({ where: { storageKey: key } }),
    prisma.businessDocumentVersion.findFirst({
      where: { storageKey: key },
      include: { document: true },
    }),
  ]);

  if (receipt) {
    if (!scopeAllowsRecord(scope, receipt)) return false;
    if (receipt.studioExpense && !scopeAllowsRecord(scope, receipt.studioExpense)) return false;
    return true;
  }
  if (document) {
    if (
      ctx.kind === "accountant" &&
      document.generatedByAccountantId === ctx.accountantAccess.id &&
      !document.legalEntityId &&
      !document.businessBrandId
    ) {
      return true;
    }
    return scopeAllowsRecord(scope, document);
  }
  if (expense) return scopeAllowsRecord(scope, expense);
  if (invoice) return scopeAllowsRecord(scope, invoice);
  if (businessDocument) {
    if (ctx.kind === "owner") return businessDocument.storageStatus === "AVAILABLE" || businessDocument.storageStatus === "ARCHIVED";
    return businessDocument.storageStatus === "AVAILABLE" && documentVisibleToScope(scope, businessDocument);
  }
  if (version) {
    // Previous versions are available to the owner only.
    return ctx.kind === "owner" && (version.document.storageStatus === "AVAILABLE" || version.document.storageStatus === "ARCHIVED");
  }
  return false;
}

export async function GET(req: Request) {
  const ctx = await getAccountantPortalContextFromRequest(req);
  if (!ctx) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  try {
    assertPermission(ctx, "canDownloadDocuments");
  } catch (e: unknown) {
    const st = typeof e === "object" && e && "status" in e ? (e as { status: number }).status : 403;
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: st });
  }

  const url = new URL(req.url);
  const keyRaw = url.searchParams.get("key");
  if (!keyRaw) {
    return NextResponse.json({ ok: false, error: "key required." }, { status: 400 });
  }
  const key = keyRaw.replace(/^\//, "");
  const businessKey = key.startsWith("accounting/business-documents/") || key.startsWith("accounting/exports/");
  if (!isAccountingPrivateKey(key) && !businessKey) {
    return NextResponse.json({ ok: false, error: "Invalid key." }, { status: 400 });
  }
  if (key.includes("..") || !(await keyBelongsToAuthorizedRecord(key, ctx))) {
    return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  }
  if (key.startsWith("accounting/exports/")) {
    return NextResponse.json({ ok: false, error: "Download export packages from the package link." }, { status: 404 });
  }

  await auditAccountantAction({
    ctx,
    action: "accountant.download",
    metadata: { key },
    req,
  });

  try {
    if (!usesLocalStorage()) {
      const signed = await signedPrivateDownload(key, 120);
      if (!signed) return NextResponse.json({ ok: false, error: "Storage not configured." }, { status: 500 });
      const res = NextResponse.redirect(signed);
      res.headers.set("Cache-Control", "no-store");
      return res;
    }
    const bytes = await getPrivateObject(key);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Storage not configured." }, { status: 500 });
  }
}
