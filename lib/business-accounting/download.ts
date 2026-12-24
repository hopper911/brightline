import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAccountantPortalContextFromRequest, auditAccountantAction } from "@/lib/accountant/auth";
import { loadAccountantScope, scopeAllowsRecord } from "./access";
import { documentVisibleToScope, logDocumentAccess } from "./documents";
import { documentFileAccess, versionFileAccess } from "./file-access";
import { PACKAGE_SECTION_PERMISSIONS, type PackageManifest } from "./export-package";
import { getPrivateObject, signedPrivateDownload } from "./storage";

function disposition(fileName: string, inline: boolean): string {
  const safe = fileName.replace(/["\r\n]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${safe}"`;
}

const INLINE_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "image/gif", "text/plain"]);

export async function serveBusinessDocument(req: Request, id: string, audience: "owner" | "accountant") {
  const ctx = await getAccountantPortalContextFromRequest(req);
  if (!ctx) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  if (audience === "owner" && ctx.kind !== "owner") {
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }
  if (ctx.kind === "accountant" && !ctx.permissions.canDownloadDocuments) {
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }
  const doc = await prisma.businessDocument.findUnique({ where: { id }, include: { versions: true } });
  if (!doc) return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  const scope = await loadAccountantScope(ctx);
  if (!documentVisibleToScope(scope, doc)) {
    return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  }
  const url = new URL(req.url);
  const versionParam = url.searchParams.get("version");
  let key = doc.storageKey;
  let fileName = doc.fileName;
  let mimeType = doc.mimeType;
  if (versionParam) {
    if (ctx.kind !== "owner") return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
    const version = doc.versions.find((v) => v.version === Number(versionParam));
    if (!version) return NextResponse.json({ ok: false, error: "Version not found." }, { status: 404 });
    const decision = versionFileAccess(version, ctx.kind);
    if (!decision.allowed) return NextResponse.json({ ok: false, error: decision.reason }, { status: decision.status });
    key = version.storageKey;
    fileName = version.fileName;
    mimeType = version.mimeType;
  } else {
    const decision = documentFileAccess(doc, ctx.kind);
    if (!decision.allowed) return NextResponse.json({ ok: false, error: decision.reason }, { status: decision.status });
  }
  const preview = url.searchParams.get("preview") === "1";
  const inline = preview && INLINE_TYPES.has(mimeType);

  await logDocumentAccess(doc.id, ctx.kind, ctx.kind === "accountant" ? ctx.accountantAccess.id : null, preview ? "preview" : "download");
  await auditAccountantAction({ ctx, action: "business.document.download", entityType: "BusinessDocument", entityId: doc.id, req });

  try {
    if (!preview) {
      const signed = await signedPrivateDownload(key, 120);
      if (signed) {
        const res = NextResponse.redirect(signed, 302);
        res.headers.set("Cache-Control", "no-store");
        return res;
      }
    }
    const bytes = await getPrivateObject(key);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": inline ? mimeType : "application/octet-stream",
        "Content-Disposition": disposition(fileName, inline),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "The file could not be retrieved." }, { status: 404 });
  }
}

export async function serveExportPackage(req: Request, id: string) {
  const ctx = await getAccountantPortalContextFromRequest(req);
  if (!ctx) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  if (ctx.kind === "accountant" && !ctx.permissions.canExportReports) {
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }
  const pkg = await prisma.accountingExportPackage.findUnique({ where: { id } });
  if (!pkg || !pkg.storageKey) return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  if (ctx.kind === "accountant" && pkg.generatedByAccountantId !== ctx.accountantAccess.id) {
    return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  }
  if (ctx.kind === "accountant") {
    const scope = await loadAccountantScope(ctx);
    if (!scopeAllowsRecord(scope, { legalEntityId: pkg.legalEntityId, brandId: pkg.brandId })) {
      return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
    }
    // Packages created before section tracking are treated as containing every section.
    const recorded = (pkg.manifest as Partial<PackageManifest> | null)?.sections;
    const sections = Array.isArray(recorded) ? recorded : (Object.keys(PACKAGE_SECTION_PERMISSIONS) as Array<keyof typeof PACKAGE_SECTION_PERMISSIONS>);
    if (sections.some((section) => !ctx.permissions[PACKAGE_SECTION_PERMISSIONS[section]])) {
      return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
    }
  }
  if (pkg.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ ok: false, error: "This download has expired." }, { status: 410 });
  }
  await auditAccountantAction({ ctx, action: "accounting.export.download", entityType: "AccountingExportPackage", entityId: pkg.id, req });
  try {
    const signed = await signedPrivateDownload(pkg.storageKey, 120);
    if (signed) {
      const res = NextResponse.redirect(signed, 302);
      res.headers.set("Cache-Control", "no-store");
      return res;
    }
    const bytes = await getPrivateObject(pkg.storageKey);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": disposition(pkg.fileName, false),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "The package could not be retrieved." }, { status: 404 });
  }
}
