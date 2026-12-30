# Studio OS — Technical Engineering Case Study

**Project:** FDE-SO-001 · Bright Line Photography · MiroTech Solutions  
**Stack:** Next.js App Router, TypeScript, Prisma 5.22, PostgreSQL (Neon), Sharp, Vitest  
**Code root:** `brightline/lib/modules/**`, `brightline/prisma/migrations/20261216*`  
**Evidence cutoff:** Day 12 (2026-12-16)

---

## 1. Engineering context

Bright Line Photography’s production site (`brightlinephotography.com`) is a Next.js App Router application with Prisma/Neon, R2-oriented media tooling, admin/studio/accountant/client surfaces, and established security truth modules under `lib/truth/`. Studio OS was implemented **inside** this application rather than as a separate product binary, so marketing chrome, CSRF edge rules, MIME allowlists, and brand locks remained intact.

Business requirements (Days 1–2) centered on connecting inquiry → CRM → project production → collaboration → delivery → finance, with optional AI assistance and automation, on an isolated development database (`ep-snowy-smoke-awnivpd8`).

## 2. Architecture strategy

A **modular monolith** was selected over microservices. Retrospective alternatives (separate service per domain, greenfield CRM SaaS) would have multiplied deployment, auth, and data-consistency surfaces without matching the engagement’s timeline or the client’s existing Nest of routes and operators.

Reuse of Next.js route handlers, Prisma models, and PostgreSQL preserved transactional boundaries. Domain code lives under `lib/modules/{crm,onboarding,assets,galleries,delivery,finance,studio-ai,automation,analytics}` with shared foundations in `lib/shared/{authz,logging,errors,lifecycle,contracts}`.

## 3. Domain architecture

| Module | Responsibility | Primary entities |
| --- | --- | --- |
| CRM | Leads, status, inquiry idempotency | `StudioLead` |
| Onboarding | Convert → client/project/tasks/schedule | `StudioClient`, `StudioProject`, tasks |
| Assets | Ingest, validate, derivatives | `StudioMedia`, `StudioMediaDerivative` |
| Galleries | Publish, select, approve | `StudioGallery`, approvals |
| Delivery | Packages, tokens, downloads | delivery package models |
| Finance | DRAFT/TEST invoices, PDF | `StudioInvoice` |
| Studio AI | Executions, review | `StudioAiExecution` |
| Automation | Events + runs | `DomainOutbox`, `StudioAutomationRun` |
| Reliability | Replay + delivery keys | `StudioWebhookReplay`, `StudioIntegrationDelivery` |
| Analytics | Metrics, CSV, quality | read models over Studio OS tables |

Activity history reuses `StudioNotification` (ADR-011 style) rather than a parallel timeline store.

## 4. Transactional engineering

Qualified lead conversion (`lib/modules/crm/convert.ts`) creates or associates a client, creates a project, generates category-specific production tasks, and optionally schedules a shoot inside a database transaction. Idempotent re-conversion returns the existing result. Unauthorized client actors are rejected at the service boundary (unit + DB coverage).

## 5. Digital production

Local ingestion (`lib/modules/assets`) discovers files under an authorized root, validates MIME/magic bytes/size/dimensions/path/symlinks, computes content checksums for project-scoped idempotency, writes `StudioMedia`, and generates THUMB/WEB_FULL derivatives via Sharp. Storage is abstracted (`storage` helpers) so local roots can later target isolated object storage. **Cloud delivery was not provisioned**; production Spaces credentials were not used for Studio OS writes.

## 6. Customer collaboration

Galleries are project-scoped, published with revision semantics, and accessed through authenticated client sessions—not bare identifiers. Selections and approvals are revision-aware. Delivery packages stream authorized items; cross-client access is denied in authorization matrix unit tests. Full browser IDOR walkthrough remains incomplete.

## 7. Financial integrity

Invoices use `Decimal` fields. TEST invoices are identified via notes/instructions markers (`isTestInvoice`) and excluded from business revenue labeling in studio analytics. Dashboard paid aggregates exclude TEST via note filters. Financial scans report `completeness.truncated` when the row cap (default 5,000) is exceeded—never silent omission. Stripe remains deferred; TEST invoices are not collected revenue.

## 8. Applied AI

Studio AI (`lib/modules/studio-ai`) is disabled by default. Providers separate mock vs gated OpenAI. Outputs are schema-validated; executions persist for human review; AI does not auto-qualify leads. Prompt injection fixtures and contracts are unit-tested. **Live OpenAI spend was not authorized or executed.** Mock verification must not be described as live evaluation.

## 9. Event-driven architecture

Business events publish to `DomainOutbox` with idempotency keys. `StudioAutomationRun` rows are unique per `{eventId, workflow, version}`. The engine claims leases, executes registered workflows, schedules retries with backoff, and dead-letters permanent failures. Day 11 added durable `StudioWebhookReplay` (unique scope+eventId after signature verify) and `StudioIntegrationDelivery` (unique idempotency keys for email/webhook/notification effects). Process-local Sets remain fallbacks for unit tests without DB. Exactly-once external delivery is **not** claimed.

## 10. Business intelligence

`/admin/studio-analytics` surfaces demonstration-labeled metrics from authoritative Studio OS tables—not traffic analytics (`/admin/analytics`). Metric registry, date ranges, CSV export escaping, synthetic markers, and data quality checks are covered by Day 10 tests. Financial governance excludes TEST amounts from business totals.

## 11. Security

Admin sessions use signed cookies; client gallery sessions are tokenized. Resource authorization is expressed in `lib/shared/authz/roles.ts` (expanded Day 11). CSRF and upload MIME truth locks were preserved. Webhook HMAC + timestamp skew + durable replay protect automation ingress contracts. Environment guards (`scripts/assert-db-target-safe.mjs`) refuse the known production Neon endpoint. Day 12 fixed a proxy bug: `/api/studio-os/*` incorrectly matched `/api/studio*` admin gating—public health now returns 200 when DB is healthy.

## 12. Reliability

Idempotency spans CRM keys, asset checksums, outbox/runs, and Day 11 durable delivery tables. Structured logging (`lib/shared/logging/logger.ts`) redacts secrets. Health distinguishes public liveness/readiness from admin queue diagnostics. Failure simulations (duplicate convert, transient automation, truncation, unauthorized access) are documented in Day 11 reports.

## 13. Quality assurance

| Layer | Result (Day 12) |
| --- | --- |
| Unit | 114 passed |
| DB integration (Days 5–11) | 22 passed / 5 skipped guards |
| Lint | 0 errors / 92 warnings |
| Clean-workspace build | Pass |
| Full-repo `tsc` | 20 pre-existing non–Studio OS errors |
| Browser SO-001 | Auth state generator only; journey not run |
| Hosted / cloud / live integrations | Blocked or deferred |

Test count growth tracks capability slices; it is **not** equivalent to coverage percentage claims.

## 14. Release engineering

Day 12 used a clean `/tmp` workspace because the Desktop working tree exhibits filesystem deadlocks (`Resource deadlock avoided`) affecting Prisma CLI and some file copies. `npm ci` failed on lockfile/peer drift; `npm install --legacy-peer-deps` succeeded. Sharp pinned to 0.35.6. Zod major upgrade deferred. Empty-database migration reconstruction was not executed. Git remains uncommitted on `feature/studio-os-day-04-crm` @ `151e62b`. Staging deploy was not authorized.

## 15. Architectural trade-offs

| Chose | Deferred / avoided |
| --- | --- |
| Modular monolith in existing app | Microservice split |
| Local Sharp ingest | Serverless-heavy processing |
| Mock AI + HITL | Unattended live model calls |
| Notification-backed activity | New activity schema |
| Note-based TEST detection | Dedicated `isTest` column (future) |
| Staging-first release story | Production cutover |

## 16. Future production readiness

Remaining gates: reviewed commits/push; lockfile/`npm ci`; Node engine alignment; empty-DB migrate verify; browser SO-001; isolated bucket `studio-os-dev-assets`; protected staging smoke; optional live AI/n8n/email under spend controls; Stripe only if separately scoped. Until then, production remains **NO-GO** and untouched.
