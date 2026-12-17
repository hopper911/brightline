# DAY-05 CURSOR EXECUTION PROMPT — Client Onboarding & Project Orchestration

**Project:** FDE-SO-001  
**Depends on:** Day 4 CRM on branch `feature/studio-os-day-04-crm`  
**Do not execute until Day 4 is accepted.**

---

## Objective

Convert a **QUALIFIED** `StudioLead` into durable `StudioClient` + `StudioProject` records with scheduling/task scaffolding, without incomplete or duplicated business records.

Proposed flow:

```
QUALIFIED lead → Client record → Project requirements → Project creation → Scheduling → Task generation → Ops dashboard
```

## Hard constraints

- Continue on `feature/studio-os-day-04-crm` (or merge-forward).  
- Reuse existing convert route and models — extend, do not fork.  
- Atomic transaction: client + project + lead status `WON` + activity must succeed together.  
- Duplicate client prevention by email/company (operator review, no destructive merge).  
- No production migrate/deploy/commit unless explicitly ordered.  
- No live payment / external email blasts.  
- Preserve admin auth, CSRF, truth locks.  
- Do not begin Day 6 asset pipeline work.

## Inventory to reuse

| Asset | Location |
| --- | --- |
| Convert endpoint | `app/api/admin/studio-leads/[id]/convert` |
| StudioClient / StudioProject | `prisma/schema.prisma` |
| ProjectService foundation | `lib/modules/projects` |
| Lead lifecycle | `LEAD_TRANSITIONS` — QUALIFIED → WON |
| CRM activity | `recordLeadActivity` |
| Admin projects UI | `/admin/projects`, `/admin/clients` |
| Tasks / schedule | existing StudioTask / StudioScheduleEvent models |

## Implement

1. Harden convert: require `QUALIFIED` (or document exception), transactional write, idempotent re-convert.  
2. Map lead fields → client + project defaults (category from serviceType).  
3. Generate initial tasks / schedule placeholders if models already support it.  
4. Authz: staff only; record actor on activity.  
5. Vitest: convert happy path, duplicate client handling, illegal convert from NEW, rollback on failure.  
6. Update Studio OS project dashboard visibility for converted project.  
7. Docs under `04-implementation/` + Day 6 prompt stub.

## Acceptance

- QUALIFIED SO-001 lead converts once to client+project; lead `WON`.  
- Second convert is idempotent (no duplicate project).  
- Illegal status convert rejected.  
- Tests green; no production changes.

## Out of scope

Full DAM ingest, Stripe invoicing automation, n8n, AI briefs, public case-study publish.
