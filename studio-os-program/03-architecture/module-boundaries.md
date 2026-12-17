# Module boundaries — Studio OS (10 domains)

**Rule:** Modules call each other only downward/sideways per dependency matrix. No circular imports. Prefer domain services over cross-module HTTP inside the monolith.

---

## Module 01 — CRM

| Field | Definition |
| --- | --- |
| Purpose | Capture and qualify demand |
| Ownership | Owner / studio operator |
| Existing | `ContactMessage`, `Inquiry`, `Lead`, `StudioLead`; `/api/contact`; admin leads |
| Proposed | `StudioLead` canonical; legacy Lead linked read-only then migrate |
| Inputs | Contact form, email ingest |
| Outputs | Qualified lead, declined lead |
| Dependencies | Platform (auth), Automation (events), AI (optional assist) |
| Data ownership | `StudioLead` (+ contact fields) |
| Public interfaces | `CrmService.createLead`, `qualifyLead`; REST only if needed for n8n |
| Security | CSRF on admin mutations; Turnstile on public contact |
| Failures | Spam, duplicate leads |
| Acceptance | Inquiry creates StudioLead; qualification transitions audited |

## Module 02 — Client onboarding

| Field | Definition |
| --- | --- |
| Purpose | Convert lead → client + requirements |
| Ownership | Owner |
| Existing | `StudioClient`, forms/docs (`FormTemplate`, `GeneratedDocument`) |
| Proposed | Onboarding service creates `StudioClient`, attaches docs |
| Inputs | Qualified lead, brief, signed docs |
| Outputs | Active client, project initiation request |
| Dependencies | CRM, Projects, Finance (optional deposit) |
| Data ownership | `StudioClient`, form submissions |
| Interfaces | `OnboardingService.convertLead` |
| Security | Admin/studio only |
| Failures | Incomplete requirements |
| Acceptance | Lead conversion creates StudioClient without duplicate clients |

## Module 03 — Project orchestration

| Field | Definition |
| --- | --- |
| Purpose | Job lifecycle, tasks, schedule, milestones |
| Ownership | Owner / operator |
| Existing | `StudioProject`, `StudioTask`, `StudioScheduleEvent`, stage history; `/api/projects/*` |
| Proposed | Neon SoT; n8n writes through projects API only |
| Inputs | Client, package, dates |
| Outputs | Project states, tasks, schedule |
| Dependencies | Onboarding, DAM, Client experience, Finance, Automation |
| Data ownership | `StudioProject` and children |
| Interfaces | `ProjectService.create/updateStatus`; REST `/api/projects/*` for automation |
| Security | Admin/studio/automation Bearer |
| Failures | Invalid status transitions |
| Acceptance | State machine enforced; stage history recorded |

## Module 04 — Digital asset management

| Field | Definition |
| --- | --- |
| Purpose | Ingest, process, store, register media |
| Ownership | Photographer / ops |
| Existing | `tools/upload-watcher`, Sharp, R2, Sheet, `StudioMedia`, `MediaAsset` |
| Proposed | Register to `StudioMedia` linked to `StudioProject`; Sheet = ledger view |
| Inputs | Lightroom exports |
| Outputs | R2 keys + DB rows |
| Dependencies | Projects, Platform storage |
| Data ownership | Bytes in R2; metadata in Neon |
| Interfaces | Watcher → upsert; `AssetService.attach` |
| Security | Upload MIME allowlist; no SVG/HTML |
| Failures | Partial upload, watcher down |
| Acceptance | File → R2 + StudioMedia; formula-safe Sheet writes |

## Module 05 — Client experience

| Field | Definition |
| --- | --- |
| Purpose | Private review, selection, delivery |
| Ownership | Client + owner |
| Existing | Legacy `Gallery*` + `StudioGallery*`, DeliveryPackage, `/client`, package tokens |
| Proposed | **StudioGallery + DeliveryPackage** canonical |
| Inputs | Curated media |
| Outputs | Selections, approvals, packages |
| Dependencies | DAM, Projects, Finance (post-delivery invoice) |
| Data ownership | Gallery/package rows; tokens |
| Interfaces | Client session APIs; package routes |
| Security | Token entropy, expiry, rate limits, client isolation |
| Failures | Expired token, wrong project media |
| Acceptance | SO-001 gallery→approve→deliver |

## Module 06 — Financial operations

| Field | Definition |
| --- | --- |
| Purpose | Invoice and payment |
| Ownership | Owner / accountant |
| Existing | `StudioInvoice`, `StudioPayment`, Stripe, `/accountant` |
| Proposed | Keep; webhook updates status |
| Inputs | Line items, client |
| Outputs | Invoice, paid state |
| Dependencies | Projects, Client, Platform |
| Data ownership | Invoice/payment |
| Interfaces | `FinanceService.createInvoice`; Stripe webhook |
| Security | Accountant permissions; webhook signature |
| Failures | Webhook miss, duplicate events |
| Acceptance | Test-mode checkout marks invoice paid idempotently |

## Module 07 — Workflow automation

| Field | Definition |
| --- | --- |
| Purpose | Events, notifications, external sync, retries |
| Ownership | System + owner config |
| Existing | n8n packs, `AutomationRun`, crons, followups |
| Proposed | In-process handlers + outbox for external; n8n adapter |
| Inputs | Domain events |
| Outputs | Side effects (email, Airtable patch, notify) |
| Dependencies | All domains (consume); must not own SoT |
| Data ownership | `AutomationRun`, outbox (proposed) |
| Interfaces | `EventBus.publish`; cron routes |
| Security | Scoped automation secrets |
| Failures | Downstream 5xx; poison messages |
| Acceptance | Failed run visible; retry idempotent |

## Module 08 — Applied AI

| Field | Definition |
| --- | --- |
| Purpose | Assistive intelligence with human approval |
| Ownership | Owner approves |
| Existing | `lib/ai`, generate-copy, AiGeneration/AiInvocation |
| Proposed | Lead brief + project copy first; no autonomous money/contracts |
| Inputs | Sanitized inquiry/brief |
| Outputs | Proposed structured JSON pending approval |
| Dependencies | CRM, Projects, Platform |
| Data ownership | AI execution records |
| Interfaces | `AiService.proposeBrief/proposeCopy` |
| Security | PII scrub; no secrets in prompts logs |
| Failures | Invalid JSON, model errors |
| Acceptance | Result stored as proposal until human approve |

## Module 09 — Business intelligence

| Field | Definition |
| --- | --- |
| Purpose | Metrics and dashboards |
| Ownership | Owner |
| Existing | `AnalyticsSnapshot` (thin) |
| Proposed | Read models over Neon; Day 10+ |
| Inputs | Domain events / snapshots |
| Outputs | KPI views |
| Dependencies | All (read-only) |
| Data ownership | Snapshots only |
| Interfaces | Query services |
| Security | Admin/studio only |
| Failures | Stale data |
| Acceptance | Metric definitions match Day 1 success-metrics (no fake baselines) |

## Module 10 — Platform infrastructure

| Field | Definition |
| --- | --- |
| Purpose | Auth, config, logging, monitoring, deploy, data protection |
| Ownership | Engineering |
| Existing | `proxy.ts`, `lib/truth`, admin-session, platform identity, Sentry, CI |
| Proposed | Bridge auth; gate migrations; correlation IDs |
| Inputs | Requests, env |
| Outputs | Sessions, audits, health |
| Dependencies | None upward |
| Data ownership | Platform*, audit logs, secrets (env) |
| Interfaces | Auth helpers, storage clients |
| Security | CSRF, MIME, SSRF frozen |
| Failures | Misconfig, secret leak |
| Acceptance | Truth tests pass; migrate gated |
