import { createLogger } from "@/lib/shared/logging/logger";

/**
 * Lightweight audit interface for Day 3.
 * Does not require PlatformAuditEvent writes until Day 11 reliability work;
 * logs a sanitized structured event for correlation.
 */
export async function recordAuditEvent(input: {
  actor: string;
  action: string;
  entityType: string;
  entityId?: string;
  correlationId?: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const log = createLogger({
    module: "audit",
    correlationId: input.correlationId,
  });
  log.info("audit", {
    actor: input.actor,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    ...input.meta,
  });
}
