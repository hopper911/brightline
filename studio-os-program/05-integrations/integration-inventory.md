# Integration inventory

| Name | Direction | Business purpose | Status | Secret names | Notes |
| --- | --- | --- | --- | --- | --- |
| Cloudflare R2 | Bidirectional | Media DAM | Active code | R2_*, MIROTECH_R2_* | Dual vaults |
| Neon Postgres | Bidirectional | App SoT | Active | DATABASE_URL, DIRECT_URL | |
| Google Sheets + Apps Script | Ingest write | Upload ledger | Active tools | Sheet webhook (ops) | Protect formulas |
| Airtable | Ops SoT (docs) | Projects/clients | External | Airtable tokens (ops) | Dual with Neon |
| n8n | Outbound HTTP to site | Publish automation | Artifact pack | AUTOMATION_API_SECRET, BL_INTERNAL_API_TOKEN | Live [Blocked] |
| OpenAI | Outbound | Copy/AI | Active code | OPENAI_API_KEY | |
| Stripe | Bidirectional | Payments | Active code | STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | |
| Resend | Outbound | Email | Active | RESEND_API_KEY | |
| SMTP/IMAP | Bidirectional | Studio inbox | Active | STUDIO_OS_SMTP_*, IMAP_* | |
| Cloudflare Turnstile | Bidirectional | Bot protection | Active | TURNSTILE_* | |
| Canva | OAuth | Design | Present | CANVA_* | |
| fal.ai | Outbound | Generative media | Referenced | FAL_KEY | |
| Calendly | Link-out | Scheduling | Referenced | NEXT_PUBLIC_CALENDLY_URL | No deep API |
| Sentry | Outbound | Errors | Active | (SDK DSN env) | |
| Vercel Cron | Inbound | Scheduled jobs | Configured | CRON_SECRET | |
| Mirotech site/API | Cross-tenant | Content/handoff | Present | CONTENT_API_SECRET, MIROTECH_* | Adjacent brand |
| Google Sheets Studio sync | App→Sheet | CRM sync | **Placeholder** | STUDIO_OS_SHEETS_PROVIDER | throws |

See also `02-technical-audit/api-audit.md`.
