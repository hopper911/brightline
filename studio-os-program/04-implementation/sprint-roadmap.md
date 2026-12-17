# 14-day roadmap (Day 2 revision)

| Day | Focus | Primary outputs | Status / notes |
| --- | --- | --- | --- |
| 1 | Business discovery & technical audit | Day 1 docs | **COMPLETE** |
| 2 | Unified system architecture | ADRs, contracts, proposed schema, Day 3 prompt | **COMPLETE (docs)** |
| 3 | Canonical data model & foundation | Additive schema (gated) + module façades | Spec ready — **no code until owner sign-off** |
| 4 | CRM and lead management | StudioLead path, contact→lead | Mandatory |
| 5 | Onboarding + project orchestration | convertLead + state machine | Mandatory |
| 6 | Digital asset management | Attach StudioMedia; watcher runbook | Mandatory |
| 7 | Client delivery + finance | StudioGallery→package→invoice test | Mandatory |
| 8 | Applied AI | Copy/brief propose→approve | Mandatory-light |
| 9 | Integrations + automation | n8n against Neon SoT; outbox dispatcher | Mandatory-light |
| 10 | Business intelligence | Metric wiring only | **Shrink:** definitions + 1–2 snapshots max |
| 11 | Security and reliability | Authz tests; migrate gate landed | Mandatory |
| 12 | Deployment + QA | SO-001 e2e on preview | Mandatory |
| 13 | Professional case study | Evidence pack | Mandatory |
| 14 | Commercial demo | MiroTech positioning | Mandatory |

## Scope realism

Full dual-model elimination + PlatformUser cutover + standalone retirement **will not complete** in 14 days. MVP is the **flagship SO-001 vertical slice** on Studio* with adapters. Everything else is backlog beyond Day 14.

## Protections

- No production migrate without gate + human approval  
- No real customer fixtures  
- No public redesign / multi-tenant billing  
- No Day 3 start without BL-D2-001 sign-off  
