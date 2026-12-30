# Database migration plan (docs only)

## Principles

1. **No Day 2–3 production migrate** without human approval.  
2. Prefer **additive** tables (`DomainOutbox`, `StudioMediaDerivative`, `StudioApproval`).  
3. Dual models: **stop writing** legacy first; backfill; then deprecate reads.  
4. Gate CI: build without auto `migrate deploy` on main (BL-P0-001).

## Current vs proposed

| Area | Current | Proposed | Diff |
| --- | --- | --- | --- |
| Ops entities | Studio* + legacy parallel | Studio* SoT | Policy + façades |
| Events | AutomationRun only | + DomainOutbox | Additive |
| Derivatives | Keys in media/fields | StudioMediaDerivative | Additive |
| Approvals | Spread across tables | StudioApproval optional unify | Additive then backfill |
| Airtable | External SoT | Adapter | No DB table required |

## Phased sequence

| Phase | Work | Preconditions | Rollback |
| --- | --- | --- | --- |
| M0 | Workflow gate: remove migrate from deploy.yml | Docs + PR | Revert workflow |
| M1 | Add DomainOutbox (dev/preview) | Approved schema | Drop table |
| M2 | Add StudioMediaDerivative | M1 OK | Drop table |
| M3 | Add StudioApproval + backfill from selections | M2 OK | Stop writes; keep old paths |
| M4 | App write path Studio* only | Owner SoT sign-off | Feature flag dual-write |
| M5 | Backfill Lead→StudioLead, Client→StudioClient | Mapping scripts dry-run | Restore dual-read |
| M6 | Gallery backfill legacy→StudioGallery | Client path confirmed | Keep legacy tokens valid |
| M7 | Deprecate unused reads | Metrics zero | Re-enable façades |

## Backfill requirements

- Idempotent scripts with `--dry-run`.  
- Preserve createdAt/updatedAt where possible.  
- Map foreign keys before deleting (deletion deferred beyond sprint).  
- Never invent financial totals.

## Integrity checks

- Orphan StudioMedia without R2 object (sample).  
- Invoice without client.  
- Gallery media not in project.  
- Duplicate emails across StudioClient.  
- Outbox PENDING older than SLA.

## Rollback strategy

- Expand/contract: additive first.  
- Feature flags for new write paths.  
- DB restore via Neon PITR (operator checklist — live settings Blocked Day 1/2).  
- Do not drop legacy tables in this 14-day sprint.
