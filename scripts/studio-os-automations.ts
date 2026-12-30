/**
 * Studio OS Day 9 — local automation runner (bounded, development-safe).
 *
 *   npm run studio-os:automations -- --once
 *   npm run studio-os:automations -- --once --limit 10
 *   npm run studio-os:automations -- --once --event-id <id>
 *   npm run studio-os:automations -- --once --dry-run
 *   npm run studio-os:automations -- --scan-follow-ups
 *
 * Requires db:guard / STUDIO_OS_DEV_ENDPOINT_ID. Does not start a daemon.
 */
import { PrismaClient } from "@prisma/client";
import {
  processAutomationBatch,
  processBusinessEvent,
  getAutomationStatus,
  scanFollowUpsDue,
  loadAutomationConfig,
} from "../lib/modules/automation";

function arg(name: string) {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function hasFlag(name: string) {
  return process.argv.includes(name);
}

async function main() {
  const once = hasFlag("--once");
  const dryRun = hasFlag("--dry-run");
  const scanFollowUps = hasFlag("--scan-follow-ups");
  const eventId = arg("--event-id");
  const limitRaw = arg("--limit");
  const limit = limitRaw ? Math.min(100, Math.max(1, Number(limitRaw) || 20)) : undefined;

  if (!once && !scanFollowUps) {
    console.error(
      "Usage: npm run studio-os:automations -- --once [--limit N] [--event-id ID] [--dry-run]\n" +
        "       npm run studio-os:automations -- --scan-follow-ups"
    );
    process.exit(1);
  }

  process.env.STUDIO_OS_AUTOMATION_ENABLED =
    process.env.STUDIO_OS_AUTOMATION_ENABLED || "1";
  if (!process.env.STUDIO_OS_AUTOMATION_EMAIL_MODE) {
    process.env.STUDIO_OS_AUTOMATION_EMAIL_MODE = "mock";
  }
  if (!process.env.STUDIO_OS_AUTOMATION_WEBHOOK_MODE) {
    process.env.STUDIO_OS_AUTOMATION_WEBHOOK_MODE = "mock";
  }
  if (!process.env.STUDIO_OS_AUTOMATION_N8N_MODE) {
    process.env.STUDIO_OS_AUTOMATION_N8N_MODE = "mock";
  }

  const prisma = new PrismaClient();
  try {
    const cfg = loadAutomationConfig();
    console.log(
      JSON.stringify({
        phase: "start",
        enabled: cfg.enabled,
        emailMode: cfg.emailMode,
        webhookMode: cfg.webhookMode,
        n8nMode: cfg.n8nMode,
        dryRun,
      })
    );

    if (scanFollowUps) {
      if (dryRun) {
        const overdue = await prisma.studioLead.count({
          where: {
            followUpDate: { lte: new Date() },
            status: { in: ["NEW", "REVIEWED", "QUALIFIED"] },
            convertedProjectId: null,
          },
        });
        console.log(JSON.stringify({ phase: "scan-follow-ups-dry", overdue }));
        return;
      }
      const result = await scanFollowUpsDue(prisma);
      console.log(JSON.stringify({ phase: "scan-follow-ups", ...result }));
      return;
    }

    if (dryRun) {
      const status = await getAutomationStatus(prisma);
      console.log(JSON.stringify({ phase: "dry-run-status", status }, null, 2));
      return;
    }

    if (eventId) {
      const result = await processBusinessEvent(prisma, eventId);
      console.log(JSON.stringify({ phase: "event", result }, null, 2));
    } else {
      const result = await processAutomationBatch(prisma, limit);
      console.log(JSON.stringify({ phase: "batch", result }, null, 2));
    }

    const status = await getAutomationStatus(prisma);
    console.log(JSON.stringify({ phase: "status", status }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
