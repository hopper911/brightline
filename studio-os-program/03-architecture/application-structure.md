# Application structure (implementation-ready mapping)

**Constraint:** Do **not** move files on Day 2–3 by default. Introduce `lib/modules/*` gradually as façades over existing code.

## Existing layout (canonical app)

```
brightline/brightline/
  app/                 # App Router UI + app/api route handlers
  lib/                 # domain helpers (studio, ai, storage, platform, truth…)
  components/          # UI
  prisma/schema.prisma
  tools/               # sibling workspace package — DAM watcher
```

## Target logical structure (overlay)

```
brightline/brightline/
  app/                          # KEEP — presentation + thin adapters
  lib/
    modules/                    # NEW façades (Day 3+)
      crm/
      onboarding/
      projects/
      assets/
      client-portal/
      finance/
      automation/
      intelligence/             # AI
      analytics/
    platform/                   # EXISTING + formalize
      auth/
      database/
      storage/
      logging/
      configuration/
      integrations/
    shared/
      contracts/                # Zod/TS DTOs
      validation/
      utilities/
  tests/                        # prefer colocated *.test.ts; e2e/ stays
```

## Per-module artifact needs

| Module | Domain models | Services | Repos | Zod | App I/F | Adapters | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CRM | Yes (StudioLead) | Yes | Prisma | Yes | Admin + contact | Email optional | Unit + API |
| Onboarding | StudioClient/forms | Yes | Prisma | Yes | Admin/studio | Docs | Unit |
| Projects | StudioProject… | Yes | Prisma | Yes | Studio + REST | n8n | State machine |
| Assets | StudioMedia | Yes | Prisma + R2 | Yes | Admin + tools | Watcher/Sheet | Integration |
| Client portal | StudioGallery/pkg | Yes | Prisma | Yes | /client + tokens | Email | E2E |
| Finance | Invoice/Payment | Yes | Prisma | Yes | Studio/accountant | Stripe | Webhook |
| Automation | AutomationRun/outbox | Yes | Prisma | Yes | Cron/internal | n8n/Airtable | Idempotency |
| Intelligence | AiInvocation | Yes | Prisma | Yes | Admin | OpenAI | Schema tests |
| Analytics | AnalyticsSnapshot | Thin | Prisma | Light | Admin | — | Deferred |
| Platform | Platform* | Yes | Prisma | — | proxy/auth | All | Truth/authz |

## Anti-patterns avoided

- No network hops between internal modules.  
- No premature `src/` rewrite of App Router.  
- No Desktop standalone merge during MVP.
