import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import CollaborationPanel from "./collaboration-panel";

export const dynamic = "force-dynamic";

export default async function AdminProjectCollaborationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await prisma.studioProject.findUnique({
    where: { id },
    select: { id: true, title: true, status: true, client: true, clientId: true },
  });
  if (!project) notFound();

  const [galleries, approvals, deliveries, invoices, readyAssets] = await Promise.all([
    prisma.studioGallery.count({ where: { projectId: id } }),
    prisma.studioApproval.count({ where: { projectId: id } }),
    prisma.studioDeliveryPackage.count({ where: { studioProjectId: id } }),
    prisma.studioInvoice.count({ where: { projectId: id } }),
    prisma.studioMedia.count({
      where: { projectId: id, processingStatus: "READY" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <Link
        href={`/admin/projects/${id}/edit`}
        className="text-xs uppercase tracking-[0.25em] text-white/50 hover:text-white/80"
      >
        ← Edit project
      </Link>
      <p className="mt-6 text-xs uppercase tracking-[0.35em] text-white/50">
        Studio OS · Collaboration
      </p>
      <h1 className="mt-2 font-display text-4xl text-white">{project.title}</h1>
      <p className="mt-2 text-sm text-white/55">
        {project.client} · {project.status} · {readyAssets} ready assets ·{" "}
        {galleries} galleries · {approvals} approvals · {deliveries} deliveries ·{" "}
        {invoices} invoices
      </p>
      <div className="mt-10">
        <CollaborationPanel projectId={project.id} />
      </div>
    </div>
  );
}
