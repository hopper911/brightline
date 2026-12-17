import type { PrismaClient } from "@prisma/client";
import { publishBusinessEvent } from "./events/publish";

const ACTIONABLE: string[] = ["NEW", "REVIEWED", "QUALIFIED"];

/**
 * Scan for leads with overdue follow-up dates and emit lead.follow_up_due events.
 * Occurrence key = leadId + followUpDate ISO day — changing the date creates a new occurrence.
 */
export async function scanFollowUpsDue(
  db: Pick<PrismaClient, "studioLead" | "domainOutbox">,
  now = new Date()
) {
  const leads = await db.studioLead.findMany({
    where: {
      followUpDate: { lte: now },
      status: { in: ACTIONABLE as never },
      convertedProjectId: null,
    },
    select: { id: true, followUpDate: true, status: true },
    take: 100,
  });

  const results: Array<{ leadId: string; created: boolean; eventId: string }> = [];
  for (const lead of leads) {
    if (!lead.followUpDate) continue;
    const day = lead.followUpDate.toISOString().slice(0, 10);
    const occurrenceKey = `${lead.id}:${day}`;
    const pub = await publishBusinessEvent(db, {
      eventType: "lead.follow_up_due",
      entityType: "StudioLead",
      entityId: lead.id,
      idempotencyKey: `lead.follow_up_due:${occurrenceKey}`,
      producingModule: "automation.follow_up_scanner",
      payload: { occurrenceKey, followUpDate: lead.followUpDate.toISOString(), status: lead.status },
    });
    results.push({ leadId: lead.id, created: pub.created, eventId: pub.eventId });
  }
  return { scanned: leads.length, emitted: results };
}
