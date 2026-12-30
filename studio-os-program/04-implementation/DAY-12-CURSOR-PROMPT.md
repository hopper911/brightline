# DAY-12 CURSOR PROMPT — Controlled deployment & final QA

**Program:** FDE-SO-001 Studio OS  
**Prerequisite:** Day 11 complete; production still unchanged  
**Status (2026-12-16):** Local release-engineering executed. Commits/push/Vercel/bucket remain unauthorized — see `DAY-12-IMPLEMENTATION-REPORT.md`.

## Objectives

1. Obtain authorization for the proposed commit sequence (`07-deployment/proposed-commit-plan.md`) and create a reviewed checkpoint on `feature/studio-os-day-04-crm`.  
2. Reproducible install + Prisma 5.22 generate + build on a clean machine/CI.  
3. Configure isolated preview/staging (not production): studio-os-dev or dedicated preview DB; local storage default.  
4. If authorized: provision `studio-os-dev-assets` and verify signed URLs.  
5. Unlock browser SO-001 with gitignored Playwright storage state; execute full synthetic journey.  
6. Staging smoke: health, inquiry, convert, ingest, gallery, delivery, TEST invoice, mock automation, analytics.  
7. Document go/no-go for any later production consideration; prepare rollback.  
8. Operational handoff package.

## Hard prohibitions

- No production migrations/writes/deploys without separate explicit approval.  
- No live customer email; no unpaid OpenAI spend beyond approved ceiling.  
- No weakening CSRF/MIME/nav truth locks.  
- No Google Sheet formula overwrites.  
- No Day 13+ scope creep.

## Exit criteria

- Checkpoint committed (if authorized)  
- Staging demo verified OR blockers explicitly listed  
- Browser SO-001 pass/fail recorded  
- External auth register updated with outcomes  
- PROJECT_STATUS reflects Day 12
