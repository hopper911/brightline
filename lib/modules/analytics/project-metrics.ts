import type { PrismaClient } from "@prisma/client";
import type { DateRangeResolved } from "./contracts";
import { safePercent } from "./date-ranges";

const ACTIVE_EXCLUDED = new Set(["ARCHIVED"]);
const PRODUCTION = new Set(["INGESTING", "EDITING", "SHOT"]);
const REVIEW = new Set(["PROOF_READY", "CLIENT_REVIEWING"]);
const DELIVERED = new Set(["DELIVERED", "PUBLISHED", "CASE_STUDY_DRAFT"]);

export type ProjectAnalytics = {
  totalProjects: number;
  activeProjects: number;
  scheduledProjects: number;
  inProduction: number;
  inReview: number;
  deliveredProjects: number;
  cancelledProjects: number;
  byStatus: Record<string, number>;
  byCategory: Array<{ category: string; count: number }>;
  upcomingShoots: number;
  overdueDelivery: number;
  tasksEligible: number;
  tasksDone: number;
  taskCompletionRate: number | null;
  outstandingTasks: number;
};

export async function computeProjectAnalytics(
  db: Pick<PrismaClient, "studioProject" | "studioTask" | "studioScheduleEvent">,
  range: DateRangeResolved,
  now = new Date()
): Promise<ProjectAnalytics> {
  const [projects, byCategory, upcomingShoots, overdueDelivery, taskGroups] =
    await Promise.all([
      db.studioProject.findMany({
        select: { id: true, status: true, isCancelled: true, category: true },
      }),
      db.studioProject.groupBy({
        by: ["category"],
        _count: { _all: true },
      }),
      db.studioScheduleEvent.count({
        where: {
          startsAt: { gte: now, lt: range.endExclusive },
        },
      }),
      db.studioProject.count({
        where: {
          deliveryDate: { lt: now },
          isCancelled: false,
          status: { notIn: ["DELIVERED", "PUBLISHED", "ARCHIVED"] },
        },
      }),
      db.studioTask.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
    ]);

  const byStatus: Record<string, number> = {};
  let activeProjects = 0;
  let scheduledProjects = 0;
  let inProduction = 0;
  let inReview = 0;
  let deliveredProjects = 0;
  let cancelledProjects = 0;

  for (const p of projects) {
    byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
    if (p.isCancelled) {
      cancelledProjects += 1;
      continue;
    }
    if (!ACTIVE_EXCLUDED.has(p.status)) activeProjects += 1;
    if (p.status === "SCHEDULED" || p.status === "PLANNED") scheduledProjects += 1;
    if (PRODUCTION.has(p.status)) inProduction += 1;
    if (REVIEW.has(p.status)) inReview += 1;
    if (DELIVERED.has(p.status)) deliveredProjects += 1;
  }

  let tasksDone = 0;
  let tasksCancelled = 0;
  let tasksAll = 0;
  for (const g of taskGroups) {
    tasksAll += g._count._all;
    if (g.status === "DONE") tasksDone += g._count._all;
    if (g.status === "CANCELLED") tasksCancelled += g._count._all;
  }
  const tasksEligible = tasksAll - tasksCancelled;
  const outstandingTasks = tasksEligible - tasksDone;

  return {
    totalProjects: projects.length,
    activeProjects,
    scheduledProjects,
    inProduction,
    inReview,
    deliveredProjects,
    cancelledProjects,
    byStatus,
    byCategory: byCategory.map((c) => ({
      category: c.category || "(unset)",
      count: c._count._all,
    })),
    upcomingShoots,
    overdueDelivery,
    tasksEligible,
    tasksDone,
    taskCompletionRate: safePercent(tasksDone, tasksEligible),
    outstandingTasks: Math.max(0, outstandingTasks),
  };
}
