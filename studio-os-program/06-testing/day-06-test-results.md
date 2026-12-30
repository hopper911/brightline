# Day 6 test results

**Date:** 2026-12-16

## Unit (`npm run test:studio-os`)

**66 passed / 0 failed** (excludes `*.db.integration.test.ts`)

Includes new: validate (5), process (2), lifecycle (3) + prior Day 3–5 modules.

## Database integration

| Suite | Result |
| --- | --- |
| Day 5 convert/idempotency | PASS |
| Day 6 ingest local storage | PASS (dry-run, 3 READY, duplicates, authz deny) |

Target: `ep-snowy-smoke-awnivpd8` only.

## Not executed

- Browser admin asset UI  
- `STUDIO_OS_ALLOW_R2_INGEST=1` cloud put  
- Full Next.js production build (optional; not required for gate)
