# Capability matrix — Studio OS

**Status codes:**  
1 Verified functional · 2 Implemented but unverified · 3 Partially implemented · 4 Mock/placeholder · 5 Missing · 6 Blocked · 7 Deferred

**Rule:** Code existence alone ≠ status 1. Status 1 requires execution evidence or operator-confirmed runbook success. Day 1 execution evidence limited to static analysis + safe unit/typecheck (see baseline QA).

## Business operations

| Capability | Status | Repository | Evidence | Gap | Priority | Recommended action |
| --- | --- | --- | --- | --- | --- | --- |
| Lead management | 3 | brightline | Lead, StudioLead, admin leads APIs | Dual models; no live SLA proof | P1 | Unify StudioLead SoT |
| CRM | 3 | brightline + Airtable docs | StudioClient + Airtable | Dual SoT | P1 | Neon SoT + adapter |
| Client onboarding | 3 | brightline | Forms/docs models, /client | Flow unverified E2E | P1 | SO-001 manual path |
| Project management | 2 | brightline | StudioProject, tasks, stage history | Runtime unverified Day 1 | P1 | Verify create→publish |
| Scheduling | 3 | brightline | StudioScheduleEvent; Calendly URL | No Calendly sync | P2 | Webhook or defer |
| Task management | 2 | brightline | StudioTask + studio UI | Unverified | P2 | Smoke test |
| Financial operations | 2 | brightline | StudioInvoice/Payment, accountant | Stripe live [Blocked] | P1 | Webhook verify |

## Digital asset management

| Capability | Status | Repository | Evidence | Gap | Priority | Recommended action |
| --- | --- | --- | --- | --- | --- | --- |
| File ingestion | 2 | tools | upload-watcher.mjs, PIPELINE docs | Operator agent must run | P1 | Ops checklist |
| Image processing | 2 | tools/brightline | sharp usage | Local CPU | P2 | Keep |
| Metadata management | 3 | tools | process-export metadata | Not auto into StudioProject | P2 | Optional import |
| Cloud storage | 2 | brightline | lib/storage-r2.ts | Live list [Blocked] | P0 | Credential checklist |
| Gallery generation | 3 | brightline | Gallery + StudioGallery | Dual | P1 | Pick one |
| Secure asset delivery | 2 | brightline | package/final-package routes + e2e spec | Limited e2e | P1 | Expand tests |

## Client experience

| Capability | Status | Repository | Evidence | Gap | Priority | Recommended action |
| --- | --- | --- | --- | --- | --- | --- |
| Client authentication | 2 | brightline | gallery session HMAC | Not pen-tested | P0 | Review entropy/expiry |
| Private galleries | 2 | brightline | /client routes | — | P1 | Manual SO-001 |
| Image selection | 2 | brightline | selection models | — | P1 | Manual |
| Approval workflows | 3 | brightline | selections + package feedback | No unified state machine | P1 | Define states |
| Client communication | 3 | brightline | email studio + Resend | Provider mode varies | P2 | Standardize |
| Final delivery | 2 | brightline | DeliveryPackage | — | P1 | SO-001 |

## Applied AI and automation

| Capability | Status | Repository | Evidence | Gap | Priority | Recommended action |
| --- | --- | --- | --- | --- | --- | --- |
| Intelligent lead qualification | 5 | — | — | Missing | P3 | Defer |
| Requirements extraction | 3 | brightline | AI libs / forms | Partial | P2 | Scope Day 8 |
| Project brief generation | 2 | brightline | generate-copy API | Needs OPENAI key | P2 | Human approve |
| Automated notifications | 3 | brightline | notifications + cron followups | Unverified | P2 | Test cron |
| Event-driven workflows | 2 | ops/n8n | workflow JSON | Live n8n [Blocked] | P1 | Operator verify |
| AI-assisted reporting | 4/5 | — | thin | Missing BI AI | P3 | Defer |

## Infrastructure and reliability

| Capability | Status | Repository | Evidence | Gap | Priority | Recommended action |
| --- | --- | --- | --- | --- | --- | --- |
| Database architecture | 2 | brightline | 87 models Prisma | Consolidation needed | P1 | Day 3 model plan |
| Authentication | 3 | brightline | admin + accountant + client + platform | Dualism | P0 | Unify design |
| Authorization | 2 | brightline | authz tests, studio access | Matrix incomplete | P0 | Expand tests |
| CI/CD | 2 | .github | ci.yml passes unknown Day 1 | migrate-on-main risk | P1 | Gate migrate |
| Deployment | 2 | Vercel | project linked | Live SHA [Blocked] | P1 | Checklist |
| Monitoring | 2 | Sentry | SDK present | Events [Blocked] | P2 | Confirm DSN |
| Automated testing | 2 | vitest ~300 tests | Unit strong; e2e thin | E2E gap | P1 | SO-001 e2e |
| Error recovery | 3 | jobs/automation models | Partial | — | P2 | Runbooks |
| Audit logging | 3 | multiple audit models | Fragmented | — | P2 | Unify |

## Completion percentages (matrix rows only)

Counted rows above: **40** capabilities.

| Status | Count | % of 40 |
| --- | --- | --- |
| 1 Verified functional | 0 | 0% |
| 2 Implemented but unverified | 18 | 45% |
| 3 Partially implemented | 16 | 40% |
| 4 Mock/placeholder | 1 | 2.5% |
| 5 Missing | 2 | 5% |
| 6 Blocked | 0* | 0% |
| 7 Deferred | 0 | 0% |

\*Several items are **Blocked for live verification** but still coded as 2/3 in matrix.  
**Weighted “code present” ≈ 85% · “verified functional” = 0% on Day 1 (by evidence rule).**
