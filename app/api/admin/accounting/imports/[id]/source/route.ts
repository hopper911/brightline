import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { getPrivateObject, sha256 } from "@/lib/business-accounting/storage";
import { QUARANTINED_FILE_MESSAGE, REJECTED_FILE_MESSAGE, scanCleared } from "@/lib/business-accounting/file-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await authorizeAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await params;
  const batch = await prisma.transactionImportBatch.findUnique({ where: { id } });
  if (!batch?.storageKey) return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  if (batch.scanStatus === "INFECTED") return NextResponse.json({ ok: false, error: REJECTED_FILE_MESSAGE }, { status: 409 });
  if (!scanCleared({ scanStatus: batch.scanStatus, scannedSha256: batch.scannedSha256, sha256: batch.fileHash })) {
    return NextResponse.json({ ok: false, error: QUARANTINED_FILE_MESSAGE }, { status: 409 });
  }
  try {
    const bytes = await getPrivateObject(batch.storageKey);
    if (sha256(bytes) !== batch.fileHash) {
      return NextResponse.json({ ok: false, error: QUARANTINED_FILE_MESSAGE }, { status: 409 });
    }
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${batch.fileName.replace(/["\r\n]/g, "_")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "The source file could not be retrieved." }, { status: 404 });
  }
}
