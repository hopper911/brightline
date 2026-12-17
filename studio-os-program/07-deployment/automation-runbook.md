# Automation runbook

## Symptoms → actions

| Symptom | Action |
| --- | --- |
| Pending events accumulating | `npm run studio-os:automations -- --once` or admin Process batch |
| Run stuck RUNNING | Wait for lease expiry; reclaim on next batch |
| RETRY_SCHEDULED | Wait for `nextRetryAt` or admin Retry |
| DEAD_LETTER | Inspect `lastErrorCategory`; fix cause; authorized Retry |
| Duplicate notifications | Check title fingerprint + run idempotency keys |
| Unexpected external send | Confirm modes are mock/disabled; rotate webhook secret |

## Safety

- Confirm `DATABASE_URL` host contains `STUDIO_OS_DEV_ENDPOINT_ID`
- Never point runner at production Neon (`ep-icy-field-ahhobt3q`)
- Do not activate n8n templates in production accounts during Day 9
