# Baseline test results — Day 1

**Environment:** local macOS · Node v22.22.0 · cwd `/Users/kiril/Desktop/brightline/brightline`  
**Date:** 2026-12-16

## Safety review before execution

| Command | Migrates? | Deploys? | Notifies/pays/prod mutate? | Decision |
| --- | --- | --- | --- | --- |
| `npx vitest run lib/truth lib/authz` | No | No | No | **Executed** |
| `npx tsc --noEmit` | No | No | No | **Executed** (timed out) |
| Full `npm test` | No | No | No | **Not executed** (prior full run hung >6m behind pipe buffer; replaced with focused suite) |
| `npm run test:e2e` | No (but needs app/DB) | No | Risk if misconfigured | **Not executed** |
| `npm run studio-os:verify` | No | No | Hits configured API | **Blocked** |
| `npm run build` | generate only | No | Heavy | **Not executed** |
| Sheet/Stripe/Airtable live | — | — | Yes | **Blocked** |

## Results

| Test | Classification | Command | Result | Notes |
| --- | --- | --- | --- | --- |
| Truth + authz Vitest (focused) | **Failed** | `npx vitest run lib/truth lib/authz --reporter=dot` | 29 passed, **1 failed**, 1 worker error | `lib/truth/canonical-domain.test.ts` timed out at 5000ms scanning for `.co` domain violations; duration ~447s wall clock. Log: `_vitest-truth.log` |
| Typecheck | **Failed** (timeout) | `npx tsc --noEmit` | Killed after ~180s wait loop | `_tsc.log` only contains npm workspace warning; no TS errors emitted before kill. Classify as incomplete, not as type-clean. |
| Full unit suite | **Not executed** | `npm test` | — | Superseded by focused run after hang |
| Playwright e2e | **Not executed** | `npm run test:e2e` | — | Avoid prod-adjacent risk Day 1 |
| SO-001 E2E manual | **Not executed** | Manual plan | — | Requires human + non-prod env |
| studio-os:verify | **Blocked** | `npm run studio-os:verify` | — | Needs secrets/target URL confirmation |
| Lint | **Not executed** | `npm run lint` | — | Timeboxed out |

## Interpretation

- Security truth tests mostly pass; domain-lock scan needs longer timeout or narrower scan root (environmental/performance issue — **do not “fix” app code during discovery**).
- Typecheck not proven green on Day 1.
- No production mutations performed.
- Nested git status after discovery: still only `?? AGENTS.md` (unchanged from baseline); `studio-os-program/` sits outside nested `.git`.

## SO-001 status

Designed in `workflow-test-plan.md`. **Not executed** Day 1.
