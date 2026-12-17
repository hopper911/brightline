# Observability implementation — Day 11

## Structured logging

Reuse `lib/shared/logging/logger.ts`:

- Fields: `ts`, `severity`, `module`, `operation`, `correlationId`, safe entity ids, outcome  
- Redacts secrets/tokens/signed URLs  

Instrumented modules include CRM, convert, projects, assets, galleries, delivery, finance, AI activity, and automation batch/run success.

## Health checks

| Endpoint | Audience | Behavior |
| --- | --- | --- |
| `GET /api/studio-os/health` | Public | Minimal: app + DB ok/error; optional flags without secrets |
| `GET /api/admin/studio-os/health` | Admin auth | DB, automation/AI modes, queue ages, dead-letter counts |

Disabled optional integrations do **not** fail core readiness.

## Operational surfaces (reuse)

- `/admin/studio-analytics` — BI (demonstration-labeled)  
- `/admin/automations` — runs / retry  
- Data quality helpers (Day 10)  
- Admin health queue diagnostics  

## Sentry

If already configured in the host app, reuse carefully — do not ship new customer PII to a new vendor without authorization. No new paid monitoring provisioned on Day 11.

## Diagram

```mermaid
flowchart TB
  App -->|structured JSON logs| Stdout
  App -->|liveness/readiness| PublicHealth
  App -->|queue diagnostics| AdminHealth
  AdminHealth --> DomainOutbox
  AdminHealth --> StudioAutomationRun
  Operators --> StudioAnalytics
  Operators --> AutomationsUI
```
