# Day 11 regression report

Compared to Day 10 baseline (108 unit / 18 DB / 4 skip):

| Suite | Baseline | Day 11 | Regression? |
| --- | --- | --- | --- |
| Unit | 108 pass | 114 pass | No — additive |
| DB integration | 18 pass / 4 skip | 22 pass / 5 skip | No — additive Day 11 + guard skip |
| Browser E2E | Blocked | Blocked | Unchanged |
| Production | Untouched | Untouched | OK |

## Newly resolved

- Durable webhook replay + integration delivery (DB-enforced)
- Finance truncation visibility
- Dashboard TEST exclusion in paid groupBy
- Public + admin health endpoints
- Expanded authz action matrix with unit coverage

## Remaining defects / limitations

See `07-deployment/release-risk-register.md` (cloud storage, browser auth fixture, live integrations, VCS checkpoint, staging deploy).
