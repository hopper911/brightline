# Commercial service catalog — four pillars

**Evidence base:** Studio OS FDE-SO-001. Services marked **Ready**, **After discovery**, **Needs more verification**, or **Specialist support**.

---

## Pillar 1 — Business Systems Engineering

| Service | Problem | Description | Scope | Deliverables | Prerequisites | Acceptance | Exclusions | Studio OS evidence | Limits | Risk | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Custom internal apps | Ops need tailored UI | Build modular app modules in client stack | Agreed domains only | Code, tests, handoff | Repo/env access | Criteria in SOW | Full product org | Admin CRM/analytics UI | Uncommitted code | Scope creep | After discovery |
| CRM & workflow | Inquiry ≠ work | Lead/project lifecycle | One intake→project path | CRM + convert | Form/API | Synthetic + agreed UAT | Marketing CRM suites | Contact→Lead→convert | Browser E2E incomplete | Data migration | Ready (focused) |
| Project orchestration | Manual task setup | Templates, tasks, schedule | Defined categories | Task engine | Domain rules | DB/tests | Full PM suite | Day 5 onboarding | — | Complexity | Ready |
| Customer portals | Insecure sharing | Auth’d galleries/delivery | Scoped resources | Portal flows | Auth model | Cross-client deny tests | Public CDN social | Galleries/delivery | Cloud delivery blocked | Storage | Needs verification for hosted |
| Digital asset mgmt | Untracked files | Ingest, validate, derivatives | Local or approved storage | Pipeline | Storage policy | Synthetic ingest | Full DAM SaaS | Day 6 assets | Cloud bucket N | Infra | After discovery |
| App modernization | Legacy friction | Incremental module modernization | Bounded surfaces | ADR + modules | Existing app | Regression suite | Full rewrite | Modular monolith in Next.js | — | Coupling | After discovery |

## Pillar 2 — Systems Integration & Automation

| Service | Problem | Description | Status |
| --- | --- | --- | --- |
| API / webhook integration | Fragile connectors | Contracts, signatures, allowlists | Ready (design); live providers need verify |
| Workflow automation | Manual notify/follow-up | Outbox, workflows, retries | Ready for internal/mock; live email/n8n **Needs verification** |
| Event-driven processing | Lost events | Postgres outbox + runs | Ready |
| Integration reliability | Dupes/replays | Durable replay + delivery keys | Ready |
| Notification systems | Noise/missed alerts | Activity via notification bus | Ready (internal) |

**Exclusions (typical):** 24/7 monitoring, guaranteed exactly-once external delivery.

## Pillar 3 — Applied AI & Data Intelligence

| Service | Problem | Description | Status |
| --- | --- | --- | --- |
| AI readiness assessment | Unclear AI fit | Policy, data, HITL needs | Ready |
| Structured extraction | Messy intake | Schema-validated outputs | Ready (mock-proven) |
| AI-assisted workflows | Assist ops | Provider abstraction + review | **Needs verification** for live model |
| HITL systems | Liability | Mandatory human gates | Ready |
| Data engineering / BI | Untrusted totals | Metrics, TEST exclusion, completeness | Ready (reporting); migration rebuild N |
| Operational reporting | No visibility | Dashboards + CSV | Ready |

**Rule:** Never market “live AI production” until spend-authorized evaluation exists.

## Pillar 4 — Engineering Reliability & Modernization

| Service | Problem | Description | Status |
| --- | --- | --- | --- |
| Technical assessment | Unknown debt | Audit + roadmap | Ready |
| Security hardening | Authz/env risk | Guards, authz, CSRF preservation | Ready (app-level; not pen-test cert) |
| DB migration engineering | Drift/fear | Prisma migrate runbooks | After discovery; empty rebuild N |
| Automated testing | Fragile releases | Unit + DB integration | Ready |
| Tech debt remediation | Blockers | Targeted fixes | After discovery |
| Release preparation | Untested deploys | Clean build, staging plan | Ready as practice; hosted staging N |
| Operational monitoring | Blind ops | Health endpoints, logging | Ready (basic) |

## Marketing caution list (do not claim “fully verified” yet)

- Hosted cloud delivery / signed URLs  
- Live OpenAI / n8n / email / Stripe  
- Browser E2E portfolio proof  
- Production cutover  
- Fixed ROI percentages  
