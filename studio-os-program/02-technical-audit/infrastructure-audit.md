# Infrastructure and deployment audit

## Verified from repository

| Component | Finding | Evidence |
| --- | --- | --- |
| GitHub repo | `hopper911/brightline` | git remote (creds redacted) |
| Vercel app | projectName `brightline`, projectId `prj_0enO0mw7g3Sec9vniRQ0POVajPQU` | `.vercel/project.json` |
| Production domain | `https://brightlinephotography.com` | brand-lock, env example |
| Media host | `https://media.brightlinephotography.com` | env example |
| Legacy redirect | `.co` → `.com`, www → apex | `vercel.json` |
| Neon | Via `DATABASE_URL` / `DIRECT_URL` / `PRISMA_DATABASE_URL` | `.env.example`, Prisma |
| R2 | Brightline + Mirotech buckets | R2_* / MIROTECH_R2_* |
| CI | `ci.yml` lint/typecheck/vitest/e2e ephemeral Postgres | `.github/workflows` |
| Deploy workflow | `deploy.yml` on `main`: **prisma migrate deploy** then build | Fact — high caution |
| Manual migrate | `prod-migrate.yml` workflow_dispatch | Fact |
| Crons | `/api/cron/followups`, `/api/cron/platform-jobs` | vercel.json |
| Monitoring | Sentry Next SDK | package + instrumentation |
| Standalone Studio OS | Separate Vercel project name `studio-os` | Desktop light inventory |

## Environment variable names only

From `brightline/.env.example` (non-exhaustive of all runtime):  
`DATABASE_URL`, `DIRECT_URL`, `PRISMA_DATABASE_URL`, `ADMIN_ACCESS_CODE`, `ADMIN_SESSION_SECRET`, `AUTOMATION_API_SECRET`, `BL_INTERNAL_API_TOKEN`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `FAL_KEY`, `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, `CANVA_REDIRECT_URI`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_ENDPOINT`, `R2_REGION`, `R2_PUBLIC_URL`, `NEXT_PUBLIC_R2_PUBLIC_URL`, `NEXT_PUBLIC_HERO_VIDEO_KEY`, `NEXT_PUBLIC_HERO_POSTER_KEY`, `MIROTECH_R2_*`, `S3_*`, `RESEND_API_KEY`, `CONTACT_NOTIFY_EMAIL`, `RESEND_FROM`, `CRON_SECRET`, `STUDIO_OS_EMAIL_*`, `STUDIO_OS_SMTP_*`, `STUDIO_OS_IMAP_*`, `NEXT_PUBLIC_CALENDLY_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_MEDIA_URL`, `MIROTECH_CONTENT_API_URL`, `CONTENT_API_SECRET`, `MIROTECH_SITE_URL`, `MIROTECH_ADMIN_HANDOFF_SECRET`, `PLATFORM_SSO_EXCHANGE_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SEED_TOKEN`.

Also referenced in docs: `N8N_*`, sheet webhook URLs (ops).

## Environment separation

| Env | App | DB | Notes |
| --- | --- | --- | --- |
| Local | next dev | local/Neon branch [Assumption] | Node 22 vs engines 24 |
| Preview | Vercel preview | unknown branching [Blocked] | |
| Production | Vercel prod | Neon primary | Hobby limits |

## Operational risks

1. `deploy.yml` auto-migrates production on main push.
2. Vercel Hobby Fast Origin Transfer for R2-through-serverless.
3. Dual Vercel projects (brightline vs studio-os) risk divergent deploys.
4. Live Neon/R2/Vercel dashboards not queried Day 1 [Blocked].

## Manual verification checklist (blocked Day 1)

- [ ] Confirm active Vercel production deployment SHA vs git HEAD
- [ ] Confirm Neon primary branch and PITR/backup settings
- [ ] Confirm R2 bucket CORS and public URL mapping
- [ ] Confirm n8n host URL and last successful workflow run
- [ ] Confirm Airtable base still in use
- [ ] Confirm Stripe webhook endpoint live
- [ ] Confirm Sentry project receiving events

## Infrastructure diagram

```mermaid
flowchart TB
  subgraph git [GitHub]
    Repo[brightline_repo]
    GHA[GitHub_Actions]
  end
  subgraph vercel [Vercel]
    Prod[Production_brightline]
    Preview[Preview_deploys]
  end
  subgraph data [Data]
    Neon[(Neon_Postgres)]
    R2[(Cloudflare_R2)]
  end
  subgraph edge [External]
    Stripe[Stripe]
    Email[Email_providers]
    AT[Airtable]
    N8N[n8n]
    Sheet[Google_Sheet]
  end
  Repo --> GHA
  Repo --> Prod
  Prod --> Neon
  Prod --> R2
  Prod --> Stripe
  Prod --> Email
  N8N --> Prod
  AT --> N8N
  LocalWatcher[Local_tools] --> R2
  LocalWatcher --> Sheet
```
