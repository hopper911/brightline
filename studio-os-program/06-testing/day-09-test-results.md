# Day 9 test results

**Date:** 2026-12-16  
**Target DB:** `ep-snowy-smoke-awnivpd8` (verified)

## Unit

```
Test Files  22 passed
Tests       97 passed
```

Includes 14 new Day 9 contract/security/adapter tests.

## Database integration (Days 5–9)

```
Test Files  5 passed
Tests       15 passed | 4 skipped
```

Skipped guards unchanged (production write prevention / cloud storage / related environment gates from prior days).

## Day 9 SO-001 automation scenarios

| Scenario | Result |
| --- | --- |
| A Customer inquiry | PASS |
| B Follow-up reminder | PASS |
| C Client approval | PASS |
| D Failure recovery | PASS |

## Distinguishing mock vs live

| Integration | Verified |
| --- | --- |
| Mock email | Yes |
| Mock webhook / n8n adapter | Yes |
| Live n8n | No |
| Live email | No |
| Browser E2E | No |

## Metrics sample (synthetic, post-run)

| Metric | Value |
| --- | --- |
| Outbox events total | 24 |
| Pending | 3 |
| Processed | 16 |
| Runs succeeded | 14 |
| Avg execution ms | ~101 |
