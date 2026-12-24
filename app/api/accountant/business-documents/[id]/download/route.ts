import { serveBusinessDocument } from "@/lib/business-accounting/download";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return serveBusinessDocument(req, id, "accountant");
}
