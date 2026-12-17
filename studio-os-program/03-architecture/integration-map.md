# External integration architecture

## Diagram 4 — integrations

```mermaid
flowchart TB
  App[Brightline_Next_App]
  App --> Neon[(Neon)]
  App --> R2[(R2)]
  App --> Stripe[Stripe]
  App --> OpenAI[OpenAI]
  App --> Email[Resend_SMTP_IMAP]
  App --> Sentry[Sentry]
  App --> Turnstile[Turnstile]
  N8N[n8n] -->|Bearer| App
  AT[Airtable] <--> N8N
  Watcher[Local_Watcher] --> R2
  Watcher --> Sheet[Google_Sheet]
  Canva[Canva_OAuth] --> App
  Cron[Vercel_Cron] -->|CRON_SECRET| App
```

## Diagram 5 — infrastructure (proposed target same hosts)

```mermaid
flowchart TB
  GH[GitHub] --> Vercel[Vercel_Hobby]
  Vercel --> Neon[(Neon)]
  Vercel --> R2[(R2)]
  GHA[GitHub_Actions] -->|ci_no_prod_migrate| GH
  ManualMigrate[prod_migrate_workflow] -->|gated| Neon
  OpsLaptop[Ops_laptop_watcher] --> R2
```

**Change from current:** prefer gated `prod-migrate.yml` over auto-migrate on every main deploy (`deploy.yml` risk called out in security audit).
