import type { PrismaClient } from "@prisma/client";
import {
  WORKFLOW_TEMPLATES,
  resolveWorkflowTemplateKey,
  templateLabelKey,
  type WorkflowTemplateKey,
} from "./templates";

type Db = Pick<PrismaClient, "studioTask">;

/**
 * Idempotent task generation for a converted StudioProject.
 * Skips if any task already carries the template label.
 */
export async function generateProjectTasksFromTemplate(
  db: Db,
  input: {
    projectId: string;
    clientId?: string | null;
    serviceType?: string | null;
    templateKey?: WorkflowTemplateKey;
  }
) {
  const key = input.templateKey ?? resolveWorkflowTemplateKey(input.serviceType);
  const template = WORKFLOW_TEMPLATES[key];
  const label = templateLabelKey(key);

  const existing = await db.studioTask.findFirst({
    where: {
      studioProjectId: input.projectId,
      labels: { has: label },
    },
    select: { id: true },
  });
  if (existing) {
    return { created: false, templateKey: key, taskCount: 0 };
  }

  let created = 0;
  for (const task of template.tasks) {
    await db.studioTask.create({
      data: {
        title: task.title,
        description: task.description,
        status: "TODO",
        priority: "MEDIUM",
        studioProjectId: input.projectId,
        studioClientId: input.clientId ?? null,
        sortOrder: task.sortOrder,
        labels: [label],
      },
    });
    created += 1;
  }

  return { created: true, templateKey: key, taskCount: created };
}
