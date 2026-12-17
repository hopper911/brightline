# Engineering competency matrix — FDE-SO-001

Depth: **D** demonstrated · **P** partial · **N** not demonstrated (honest)

| Competency | Implementation | Code evidence | Verification | Depth | Gap |
| --- | --- | --- | --- | --- | --- |
| Modular architecture | Domain modules + shared libs | `lib/modules`, `lib/shared` | Architecture docs + tests | D | — |
| TypeScript / Next.js | App Router APIs + admin UI | `app/api/**`, admin pages | Build pass; full-repo tsc debt | P | 20 pre-existing tsc errors |
| Domain services / APIs | CRM→analytics services | module `service.ts` files | Unit + DB | D | Browser incomplete |
| Validation | Zod schemas, MIME, contracts | contact schema, AI contracts | Unit | D | Zod 3 advisory accepted |
| PostgreSQL / Prisma | Models + migrations Day 3–11 | `prisma/schema.prisma`, `20261216*` | DB tests | D | Empty rebuild N |
| Transactions / modeling | Convert TX, FKs, decimals | convert, finance | DB | D | — |
| Metadata pipelines | Media + derivatives | assets module | DB | D | Cloud N |
| Analytics aggregation | Metric registry, scans | analytics module | Unit + DB | D | 5k scan limit |
| Env isolation | DB guards, staging matrix | `assert-db-target-safe.mjs` | Guard tests | D | Staging deploy N |
| Object storage architecture | Abstraction + guides | storage helpers, guides | Design | P | Bucket not provisioned |
| Credential boundaries | No prod writes in scripts | env guides | Process | D | — |
| Deploy preparation | Clean build, CI notes | Day 12 docs | Local build | P | No remote CI/push |
| AI provider abstraction | Mock/live split | studio-ai providers | DB mock | P | Live eval N |
| Structured outputs / prompts | Zod contracts, registry | contracts, prompts | Unit | D | — |
| HITL / usage controls | Review + disabled default | service, config | DB | D | Concurrent limit P |
| Events / outbox / retries | Engine + registry | automation | DB | D | Live n8n N |
| Webhooks / idempotency | HMAC + durable tables | webhook-security, durable-delivery | Unit + DB | D | — |
| Authorization / isolation | Role matrix | authz/roles | Unit | P | Browser IDOR N |
| Financial integrity | TEST exclusion, completeness | finance-metrics, dashboard | Unit | D | — |
| Health / logging | Health routes, logger | health routes, logger | Local curl | D | APM optional |
| Discovery / UX / reporting | Admin analytics, CRM UI | admin pages | Local/DB | P | Screenshots N |
| Automated testing | Vitest unit + DB | day05–11 tests | 114 / 22+5 | D | E2E N |
| Migration / release docs | Runbooks, Day 12 | `07-deployment/**` | Docs | P | Hosted release N |

**Cloud and live AI/n8n/email are not claimed as fully demonstrated expertise.**
