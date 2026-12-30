# Automation registry

Code-defined in `lib/modules/automation/registry.ts` (no visual editor, no arbitrary code from DB).

| Workflow ID | Trigger | Purpose |
| --- | --- | --- |
| `new_lead_notify` | `lead.created` | Internal + mock email/webhook |
| `follow_up_reminder` | `lead.follow_up_due` | Reminder + mock email |
| `lead_converted_onboarding` | `lead.converted` | Confirm onboarding (no task regen) |
| `gallery_approved_notify` | `gallery.approved` | Operator notify — no auto delivery |
| `ai_analysis_ready` | `ai.analysis_completed` | Human review required |
| `invoice_issued_notify` | `invoice.issued` | TEST invoice visibility |

Each entry defines version, enabled flag, maxAttempts, timeoutMs, and handler.
