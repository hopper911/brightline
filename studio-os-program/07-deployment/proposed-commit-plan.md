# Proposed commit plan — Studio OS checkpoint (NOT EXECUTED)

**Branch:** `feature/studio-os-day-04-crm`  
**Base:** `151e62b`  
**Authorization required before any `git commit` / `git push`.**

## Principles

1. Atomic, reviewable commits by capability day.
2. Exclude secrets, local storage blobs, playwright auth state, Desktop noise.
3. Do not mix Jobseeker / parent-folder unrelated changes.
4. Migrations travel with schema + guards for that day.

## Suggested sequence

1. **chore(studio-os): shared foundation (authz, logging, errors, lifecycle, contracts)**  
   `lib/shared/**`, related unit tests

2. **feat(studio-os): Day 3–4 CRM + convert + contact integration**  
   CRM services, admin leads UI/API, contact route wiring, Day 3–4 migrations if any foundation tables

3. **feat(studio-os): Day 5 idempotency + DB target guards**  
   `scripts/assert-db-target-safe.mjs`, prisma-with-*-env, Day 5 migration

4. **feat(studio-os): Day 6 asset ingestion (local storage)**  
   assets module, ingest script, Day 6 migration, admin assets UI

5. **feat(studio-os): Day 7 galleries, delivery, TEST invoices**  
   galleries/delivery/finance modules, client routes, Day 7 migration

6. **feat(studio-os): Day 8 mock AI + human review**  
   studio-ai module, admin AI panel, Day 8 migration

7. **feat(studio-os): Day 9 automation engine + mock adapters**  
   DomainOutbox/runs, registry, admin automations UI, Day 9 migration

8. **feat(studio-os): Day 10 studio analytics**  
   analytics module, `/admin/studio-analytics`, Day 10 artifacts

9. **feat(studio-os): Day 11 reliability hardening**  
   Day 11 migration, durable delivery/replay, health routes, finance completeness, authz matrix, tests/docs under `studio-os-program/`

10. **docs(studio-os): program reports Days 3–11 + runbooks**  
    `studio-os-program/**` (if tracked in same repo; otherwise separate docs commit path)

## Explicitly exclude

- Production `.env*` contents
- `.studio-os-local-storage/**`
- `e2e/.auth/**`, `*.storage-state.json`
- Parent Desktop personal files / `my-neon-app/`
- Unrelated `codex/jobseeker` tree if present outside this repo

## Push / deploy

Blocked until explicit authorization. Prefer preview/staging before production.
