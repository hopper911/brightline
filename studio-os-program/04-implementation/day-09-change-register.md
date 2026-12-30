# Day 9 change register

| Area | Path / artifact |
| --- | --- |
| Schema | `StudioAutomationRun`, DomainOutbox columns |
| Migration | `20261216270000_studio_os_day09_automation` |
| Module | `lib/modules/automation/**` |
| Publish hooks | CRM, convert, galleries, finance, studio-ai |
| Runner | `scripts/studio-os-automations.ts` · `npm run studio-os:automations` |
| Admin UI | `app/admin/(dashboard)/automations/**` |
| APIs | `app/api/admin/studio-automations/**` |
| Tests | `contracts.test.ts`, `day09.db.integration.test.ts` |
| n8n templates | `05-integrations/n8n-workflows/*.json` |
| Docs | Day 9 implementation + integration + testing packs |
