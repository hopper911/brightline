import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ProjectAssetsPanel from "./assets-panel";

export const dynamic = "force-dynamic";

export default async function AdminProjectAssetsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await prisma.studioProject.findUnique({
    where: { id },
    select: { id: true, title: true, status: true, client: true },
  });
  if (!project) notFound();

  const [total, ready, failed] = await Promise.all([
    prisma.studioMedia.count({ where: { projectId: id } }),
    prisma.studioMedia.count({
      where: { projectId: id, processingStatus: "READY" },
    }),
    prisma.studioMedia.count({
      where: { projectId: id, processingStatus: "FAILED" },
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
        Studio OS · Assets
      </p>
      <h1 className="mt-2 font-display text-4xl text-white">{project.title}</h1>
      <p className="mt-2 text-sm text-white/55">
        {project.client} · {project.status} · {total} assets ({ready} ready
        {failed ? `, ${failed} failed` : ""})
      </p>
      <p className="mt-3">
        <Link
          href={`/admin/projects/${id}/collaboration`}
          className="text-sm text-white/70 underline underline-offset-4 hover:text-white"
        >
          Collaboration · galleries · delivery · invoice →
        </Link>
      </p>
      <div className="mt-10">
        <ProjectAssetsPanel projectId={project.id} />
      </div>
    </div>
  );
}
