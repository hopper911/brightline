import type { Prisma, PrismaClient, ProjectStatus } from "@prisma/client";
import { assertProjectTransition } from "@/lib/shared/lifecycle/assert-transition";
import {
  ProjectTransitionInputSchema,
  type ProjectTransitionInput,
} from "@/lib/shared/contracts/projects";
import {
  notFoundError,
  validationError,
} from "@/lib/shared/errors/app-error";
import { createLogger } from "@/lib/shared/logging/logger";
import type { AuthzActor } from "@/lib/shared/authz/roles";
import { requireWrite } from "@/lib/shared/authz/roles";

export type ProjectDb = Pick<
  PrismaClient,
  | "studioProject"
  | "studioTask"
  | "studioProjectStageHistory"
  | "studioGallery"
  | "studioApproval"
  | "studioDeliveryPackage"
  | "$transaction"
>;

const CLIENT_VIEW_GALLERY = [
  "SENT",
  "CLIENT_REVIEWING",
  "SELECTIONS_RECEIVED",
  "FINALIZED",
  "DELIVERED",
] as const;

/**
 * Day 7 prerequisite gates — do not invent new ProjectStatus values.
 */
export async function assertProjectStatusPrerequisites(
  db: Pick<PrismaClient, "studioGallery" | "studioApproval" | "studioDeliveryPackage">,
  projectId: string,
  to: ProjectStatus
) {
  if (to === "CLIENT_REVIEWING") {
    const published = await db.studioGallery.findFirst({
      where: {
        projectId,
        status: { in: [...CLIENT_VIEW_GALLERY] },
        OR: [{ publishedAt: { not: null } }, { accessCode: { not: null } }],
      },
      select: { id: true },
    });
    if (!published) {
      throw validationError(
        "CLIENT_REVIEWING requires a published StudioGallery on this project"
      );
    }
  }

  if (to === "FINAL_APPROVED") {
    const gallery = await db.studioGallery.findFirst({
      where: {
        projectId,
        status: { in: ["FINALIZED", "DELIVERED", "SELECTIONS_RECEIVED", "CLIENT_REVIEWING"] },
      },
      orderBy: { updatedAt: "desc" },
      select: { id: true, revision: true },
    });
    if (!gallery) {
      throw validationError("FINAL_APPROVED requires a StudioGallery with a review revision");
    }
    const approval = await db.studioApproval.findFirst({
      where: {
        galleryId: gallery.id,
        galleryRevision: gallery.revision,
        kind: "GALLERY_SELECTION",
        status: "APPROVED",
      },
      select: { id: true },
    });
    if (!approval) {
      throw validationError(
        "FINAL_APPROVED requires an APPROVED StudioApproval for the current gallery revision"
      );
    }
  }

  if (to === "DELIVERED") {
    const pkg = await db.studioDeliveryPackage.findFirst({
      where: { studioProjectId: projectId, status: "PUBLISHED" },
      select: { id: true },
    });
    if (!pkg) {
      throw validationError(
        "DELIVERED requires a published StudioDeliveryPackage on this project"
      );
    }
  }
}

/**
 * Validate a project lifecycle transition using existing ProjectStatus enum values.
 * Does not write to the database — callers persist after assert.
 */
export function assertTransition(input: ProjectTransitionInput): {
  from: ProjectStatus;
  to: ProjectStatus;
} {
  const parsed = ProjectTransitionInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationError("Invalid project transition input", parsed.error.flatten());
  }
  const { from, to, correlationId, projectId } = parsed.data;
  const log = createLogger({ module: "projects", correlationId });
  assertProjectTransition(from, to, correlationId);
  log.info("assertTransition", { projectId, from, to });
  return { from, to };
}

export type StudioProjectListItem = {
  id: string;
  title: string;
  slug: string;
  client: string;
  clientId: string | null;
  category: string;
  status: ProjectStatus;
  location: string;
  shootDate: Date | null;
  deliveryDate: Date | null;
  updatedAt: Date;
  taskProgress: {
    total: number;
    done: number;
    percent: number;
  };
};

async function computeTaskProgress(
  db: Pick<PrismaClient, "studioTask">,
  projectId: string
) {
  const [total, done] = await Promise.all([
    db.studioTask.count({ where: { studioProjectId: projectId } }),
    db.studioTask.count({
      where: { studioProjectId: projectId, status: "DONE" },
    }),
  ]);
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, percent };
}

export const ProjectService = {
  assertTransition,

  async list(
    db: ProjectDb,
    input?: {
      status?: ProjectStatus;
      clientId?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<{ projects: StudioProjectListItem[]; hasMore: boolean }> {
    const limit = Math.min(Math.max(input?.limit ?? 50, 1), 200);
    const offset = Math.max(input?.offset ?? 0, 0);
    const where: Prisma.StudioProjectWhereInput = {};
    if (input?.status) where.status = input.status;
    if (input?.clientId) where.clientId = input.clientId;

    const rows = await db.studioProject.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: offset,
      take: limit + 1,
      select: {
        id: true,
        title: true,
        slug: true,
        client: true,
        clientId: true,
        category: true,
        status: true,
        location: true,
        shootDate: true,
        deliveryDate: true,
        updatedAt: true,
      },
    });

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;

    const projects: StudioProjectListItem[] = [];
    for (const row of slice) {
      const taskProgress = await computeTaskProgress(db, row.id);
      projects.push({ ...row, taskProgress });
    }

    return { projects, hasMore };
  },

  async getProgress(db: ProjectDb, projectId: string) {
    const project = await db.studioProject.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        title: true,
        status: true,
        shootDate: true,
        deliveryDate: true,
      },
    });
    if (!project) throw notFoundError("Project not found");
    const tasks = await computeTaskProgress(db, projectId);
    return { ...project, taskProgress: tasks };
  },

  async transitionStatus(
    db: ProjectDb,
    actor: AuthzActor,
    input: {
      projectId: string;
      to: ProjectStatus;
      correlationId?: string;
      source?: string;
      actorNote?: string;
    }
  ) {
    requireWrite(actor, { type: "project", id: input.projectId });

    const project = await db.studioProject.findUnique({
      where: { id: input.projectId },
      select: { id: true, status: true },
    });
    if (!project) throw notFoundError("Project not found", input.correlationId);

    assertTransition({
      projectId: project.id,
      from: project.status,
      to: input.to,
      correlationId: input.correlationId,
    });

    if (project.status === input.to) {
      return { projectId: project.id, from: project.status, to: input.to, changed: false };
    }

    await assertProjectStatusPrerequisites(db, project.id, input.to);

    await db.$transaction(async (tx) => {
      await tx.studioProject.update({
        where: { id: project.id },
        data: { status: input.to },
      });
      await tx.studioProjectStageHistory.create({
        data: {
          studioProjectId: project.id,
          fromStatus: project.status,
          toStatus: input.to,
          source: input.source ?? "manual",
          actorNote: input.actorNote ?? null,
          metadata: {
            actor: actor.subjectId ?? actor.role,
            correlationId: input.correlationId ?? null,
          } as Prisma.InputJsonValue,
        },
      });
    });

    return {
      projectId: project.id,
      from: project.status,
      to: input.to,
      changed: true,
    };
  },
};
