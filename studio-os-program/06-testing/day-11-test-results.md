# Day 11 test results

**Environment:** studio-os-dev `ep-snowy-smoke-awnivpd8`  
**Date:** 2026-12-16

## Unit — `npm run test:studio-os`

| Metric | Day 10 baseline | Day 11 actual |
| --- | --- | --- |
| Passed | 108 | **114** |
| Failed | 0 | **0** |
| Files | — | 24 |

Delta: +6 Day 11 reliability unit tests (durable claims, finance truncation, authz).

## DB — `npm run test:studio-os:db`

| Metric | Day 10 baseline | Day 11 actual |
| --- | --- | --- |
| Passed | 18 | **22** |
| Skipped | 4 | **5** |
| Failed | 0 | **0** |

Skipped = environment guards / unused alternate describes (not counted as pass).  
Day 11 DB: webhook replay uniqueness, delivery uniqueness, signature-before-record, concurrent claim race.

## Other checks

| Check | Result |
| --- | --- |
| DB guard against production | Pass (require-dev-marker) |
| Prisma 5.22 generate (isolated CLI) | Pass |
| Day 11 migration applied on studio-os-dev | Pass |
| Browser SO-001 | **Blocked** (no storage-state / synthetic admin login in CI-safe form) |
| Live OpenAI / n8n / email / cloud signed URL | **Blocked** (authorization) |
| `npm audit` | 17 vulns noted (sharp/zod high) — no `--force` |

## Queue snapshot post-tests

- DomainOutbox: 108 PROCESSED, 0 PENDING  
- StudioAutomationRun: 88 SUCCEEDED
