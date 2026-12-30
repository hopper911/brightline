# Day 7 — Test results

**Date:** 2026-12-16

## Unit (`npm run test:studio-os`)

| Metric | Value |
| --- | --- |
| Files | 18 passed |
| Tests | **74 passed** |
| Notes | ≥66 required; +gallery/gates/money helpers |

## DB (`test:studio-os:db` / vitest Day 5–7)

| Suite | Result |
| --- | --- |
| Day 5 onboarding | PASS (skips when off-dev) |
| Day 6 assets | PASS |
| Day 7 collaboration | **4 pass / 1 skip** (skip = off-dev guard suite) |
| Combined | **8 pass / 3 skipped** |

Target confirmed: `ep-snowy-smoke-awnivpd8`.

## Skipped / blocked guards

| Guard | Reason |
| --- | --- |
| Cloud delivery signed-URL tests | Bucket not provisioned |
| Browser SO-001 E2E | No local admin session in agent run |
| Stripe payment | Explicit Day 7 non-goal |
| `assert-db-target-safe` via npm | Intermittent FS errno -11; host verified via env parse + vitest `runIf` |
