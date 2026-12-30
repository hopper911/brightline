# Automation failure recovery tests

| Case | Coverage |
| --- | --- |
| Transient failure | Scenario D + `forceTransientFailure` hook |
| Retry scheduling | `RETRY_SCHEDULED` + `nextRetryAt` |
| Permanent / exhausted | Engine maps non-retryable → `DEAD_LETTER` |
| Succeeded short-circuit | Re-`executeAutomationRun` returns SUCCEEDED |
| Duplicate publish | Unique `idempotencyKey` on DomainOutbox |
| Duplicate run | Unique `eventId:workflowId:vN` |
| Invalid signature / replay | Unit tests in `contracts.test.ts` |
| Forbidden destination | `isAllowedWebhookUrl` unit tests |
