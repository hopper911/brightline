# Production reliability architecture

## Pillars

| Area | Design |
| --- | --- |
| Logging | Structured JSON with `correlationId`, module, action |
| Monitoring | Sentry (`@sentry/nextjs`); alert on webhook/outbox failures |
| Health | Lightweight `/api/site` or dedicated health (existing patterns); watcher heartbeats via log/Sheet status |
| Integration failure | Outbox DEAD + StudioNotification to owner |
| Retry | Exponential backoff; max attempts on AutomationRun/Outbox |
| Idempotency | Stripe event id; r2Key; domain transition guards |
| Backup | Neon PITR (verify manually); R2 versioning if enabled |
| Env separation | local / CI ephemeral DB / Vercel preview / production |
| Migrate safeguards | `prod-migrate.yml` only; no migrate on every main deploy |
| Rollback | Vercel rollback + DB expand/contract |
| Runbooks | Watcher restart; Stripe webhook replay; n8n secret rotate |

## Environments

| Env | App | DB | R2 | Shared? |
| --- | --- | --- | --- | --- |
| Local | next dev | local/neon branch | optional | Secrets local only |
| CI | GHA | ephemeral Postgres | mocked | Isolated |
| Preview | Vercel preview | preview branch preferred | non-prod prefix | Don’t share prod DB |
| Production | Vercel prod | Neon primary | prod vaults | Isolated |

## Single points of failure

- Local watcher laptop offline → ingest stops  
- Automation Bearer leak → CMS write  
- Vercel Hobby transfer exhaustion → media ops via serverless  
- Neon primary → full outage  

## Incident response (initial)

1. Detect (Sentry/user report).  
2. Triage severity (data leak > payment > publish > ingest).  
3. Contain (rotate secret, disable cron, freeze n8n).  
4. Mitigate (rollback deploy / restore).  
5. Communicate owner.  
6. Postmortem in `studio-os-program` ops notes.  
