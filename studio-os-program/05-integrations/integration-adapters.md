# Integration adapters

Boundary in `lib/modules/automation/adapters/` and `config.ts`.

| Adapter | Modes | Default when automation enabled |
| --- | --- | --- |
| Email | disabled / mock / live | mock (live blocked Day 9) |
| Webhook | disabled / mock / live | mock |
| n8n | disabled / mock / live | mock |

Missing configuration does not break CRM/project/asset flows — publish still works; adapters no-op or simulate.

Env keys: `STUDIO_OS_AUTOMATION_ENABLED`, `STUDIO_OS_AUTOMATION_EMAIL_MODE`, `STUDIO_OS_AUTOMATION_WEBHOOK_MODE`, `STUDIO_OS_AUTOMATION_N8N_MODE`, `STUDIO_OS_AUTOMATION_WEBHOOK_URL`, `STUDIO_OS_AUTOMATION_N8N_WEBHOOK_URL`, `STUDIO_OS_AUTOMATION_WEBHOOK_SECRET`, `STUDIO_OS_AUTOMATION_ALLOWED_WEBHOOK_HOSTS`.
