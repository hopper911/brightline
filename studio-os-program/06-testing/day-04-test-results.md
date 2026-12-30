# Day 4 test results

**Executed:** 2026-12-16  
**Command:** `npx vitest run lib/modules lib/shared lib/contact lib/truth/truth.test.ts`  
**Result:** **42 passed / 0 failed**

## Suites

| Suite | Tests | Result |
| --- | --- | --- |
| `lib/modules/crm/service.test.ts` | 8 | PASS |
| `lib/contact/schema.test.ts` | 5 | PASS |
| `lib/shared/contracts/crm.test.ts` | 3 | PASS |
| `lib/shared/lifecycle/statuses.test.ts` | 6 | PASS |
| `lib/shared/authz/roles.test.ts` | 4 | PASS |
| `lib/modules/projects/service.test.ts` | 2 | PASS |
| `lib/shared/*` + `lib/truth` | remainder | PASS |

## Covered behaviors

- Valid / invalid inquiry validation  
- Idempotent lead create  
- Public inquiry → StudioLead + activity  
- Legal / illegal status transitions  
- Follow-up overdue calculation  
- Service category mapping  
- Authz deny for client write on leads  
- Truth CSRF matrix unchanged for protected prefixes  

## Blocked / not automated this session

| Test | Reason |
| --- | --- |
| Live Neon persistence E2E | Isolated DB apply of Day 3 migration not authorized; no prod touch |
| Browser SO-001 click-through | Requires running app + admin session against non-prod DB |
| Concurrent duplicate race under unique index | Unique index not added (deferred) |

Log: `06-testing/_day04-vitest.log`, `_day04-regression-vitest.log`
