# Day 9 regression report

## Baseline (Day 8)

- Unit: 83 passed
- DB: 11 passed / 4 skipped

## After Day 9

- Unit: **97 passed** (+14 Day 9 contract/security/adapter tests; CRM mocks extended for outbox)
- DB Days 5–9: **15 passed / 4 skipped** (+4 Day 9 scenarios)

## Regressions introduced

None remaining. Transient failures during implementation:

1. CRM unit mocks missing `domainOutbox` — fixed
2. Gallery approval scenario missing `updateSelections` — fixed
3. Prisma generate FS deadlock — regenerated via isolated Prisma 5.22 CLI

## Ordinary flows with automation disabled

When `STUDIO_OS_AUTOMATION_ENABLED` is unset/false, adapters stay disabled; CRM/project/asset/AI-review services remain usable (publish/runner no-ops or refuse processing safely).
