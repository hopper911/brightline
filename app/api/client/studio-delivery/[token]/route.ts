import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDeliveryByAccessToken } from "@/lib/modules/delivery";
import { AppError, toHttpStatus, toPublicErrorBody } from "@/lib/shared/errors/app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    const pkg = await getDeliveryByAccessToken(prisma, token);
    return NextResponse.json({
      ok: true,
      package: {
        id: pkg.id,
        title: pkg.title,
        status: pkg.status,
        galleryRevision: pkg.galleryRevision,
        projectTitle: pkg.project.title,
        items: pkg.items.map((item) => ({
          id: item.id,
          mediaId: item.studioMediaId,
          filename: item.media.filename,
          sortOrder: item.sortOrder,
        })),
      },
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { ok: false, ...toPublicErrorBody(err) },
        { status: toHttpStatus(err) }
      );
    }
    return NextResponse.json({ ok: false, error: "Delivery not found." }, { status: 404 });
  }
}
