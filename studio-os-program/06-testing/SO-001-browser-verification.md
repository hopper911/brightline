# SO-001 browser verification — Day 11

**Status:** BLOCKED (authenticated session infrastructure)

## Blocker

Playwright config exists (`playwright.config.ts`, `e2e/package-delivery.spec.ts`) but Studio OS journey requires:

1. Synthetic administrator login without embedding credentials in git  
2. Gitignored `e2e/.auth/storage-state.json` (now ignored)  
3. Running local app against studio-os-dev  

No production-accessible test login route was added (policy).

## Scenario checklist (synthetic only)

| # | Scenario | Status |
| --- | --- | --- |
| 1–4 | Public inquiry → lead | Blocked (browser) — covered by service/DB tests |
| 5–13 | CRM qualify/convert/tasks | Blocked (browser) — DB covered |
| 14–17 | Asset ingest / READY | Blocked (browser) — Day 6 DB |
| 18–23 | Gallery publish / client approve | Blocked (browser) — Day 7 DB |
| 24–29 | Delivery / TEST invoice PDF | Blocked (browser) — Day 7 DB |
| 30–35 | Automation / analytics | Blocked (browser) — Day 9–10 DB |
| 36–40 | Cross-client deny | Blocked (browser) — authz unit Pass |

## Day 12 unlock steps

1. Create/confirm local-only synthetic admin in studio-os-dev.  
2. Operator runs one-time Playwright login; save storage state under `e2e/.auth/` (gitignored).  
3. Execute SO-001 against `http://127.0.0.1:3000` with `PLAYWRIGHT_SKIP_WEBSERVER` if already running.  
4. Capture traces/screenshots with synthetic data only.
