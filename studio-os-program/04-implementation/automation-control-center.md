# Automation control center

**Route:** `/admin/automations`  
**Detail:** `/admin/automations/[id]`

## Visibility

- Registered workflows + enabled flags
- Integration modes (email / webhook / n8n) clearly labeled mock/disabled
- Pending / processed / failed outbox counts
- Recent runs with status, attempts, event type
- Recent outbox events

## Actions

- Process bounded batch (`POST /api/admin/studio-automations/process`) with confirmation
- Retry eligible run (`POST /api/admin/studio-automations/runs/[id]/retry`) with confirmation
- Admin auth + CSRF (`rejectCrossSiteMutation`)
- No arbitrary event publishing UI; no secrets exposed
