# Configuration guide — Day 3 (names only)

| Variable | Purpose | Required? | Service |
| --- | --- | --- | --- |
| `DATABASE_URL` | Prisma | Required for DB handlers | Platform |
| `DIRECT_URL` | Migrations | Required for migrate | Platform |
| `ADMIN_SESSION_SECRET` | Admin sessions | Required for admin | Auth |
| `ADMIN_ACCESS_CODE` | Admin login | Required for admin | Auth |
| `AUTOMATION_API_SECRET` / `BL_INTERNAL_API_TOKEN` | Bearer automation | Optional until n8n | Automation |
| `OPENAI_API_KEY` | AI | Optional | Intelligence |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Payments | Optional until finance day | Finance |
| `RESEND_API_KEY` | Email | Optional | Comms |
| `R2_*` / `MIROTECH_R2_*` | Storage | Required for media | DAM |
| `CRON_SECRET` | Cron routes | Required for cron | Automation |

`loadServerConfig()` treats OpenAI/Stripe/Resend/automation as optional so module imports do not crash.
