import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import {
  ensureBlogArticleTemplates,
  saveBlogArticleTemplateStore,
} from "@/lib/blog-article-templates-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const isAdmin = await authorizeAdminRequest(req);
  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const store = await ensureBlogArticleTemplates();
  return NextResponse.json({ ok: true, store });
}

export async function PATCH(req: Request) {
  try {
    const isAdmin = await authorizeAdminRequest(req);
    if (!isAdmin) {
      return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
    }

    const storeInput =
      body && typeof body === "object" && "store" in (body as object)
        ? (body as { store: unknown }).store
        : body;

    // Guard against accidental full wipe of custom templates.
    if (
      storeInput &&
      typeof storeInput === "object" &&
      Array.isArray((storeInput as { templates?: unknown }).templates) &&
      (storeInput as { templates: unknown[] }).templates.length === 0
    ) {
      return NextResponse.json(
        { ok: false, error: "Refusing to save an empty template library." },
        { status: 400 }
      );
    }

    const store = await saveBlogArticleTemplateStore(storeInput);
    return NextResponse.json({ ok: true, store });
  } catch (error) {
    console.error("[blog-templates] PATCH failed", error);
    return NextResponse.json({ ok: false, error: "Failed to save templates." }, { status: 500 });
  }
}
