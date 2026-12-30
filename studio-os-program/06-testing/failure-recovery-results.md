# Failure recovery / simulation results — Day 11

All simulations against **studio-os-dev** or unit mocks. No production.

| Scenario | Result |
| --- | --- |
| Duplicate lead idempotency | Pass (Day 5/CRM tests) |
| Convert idempotent hit | Pass |
| Invalid asset / path escape | Pass (validate tests) |
| Unauthorized gallery access | Pass (authz + prior DB) |
| AI disabled / live blocked | Pass (config/provider) |
| Automation transient then recover | Pass (Day 9 Scenario D) |
| Expired lease reclaim | Code path present (`claimEvent` PENDING or expired PROCESSING) |
| Duplicate webhook event | Pass (Day 11 durable) |
| Worker restart delivery dedupe | Pass (DB unique survives process) |
| Financial truncation | Pass — explicit INCOMPLETE |
| Analytics query failure | Health/admin surfaces error without secrets |
| Missing cloud object | Cloud path **blocked** — local delivery verified instead |

## Diagram — automation retry

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> RUNNING: claim + lease
  RUNNING --> SUCCEEDED: handler ok
  RUNNING --> RETRY_SCHEDULED: retryable fail
  RUNNING --> DEAD_LETTER: max attempts / permanent
  RETRY_SCHEDULED --> RUNNING: nextRetryAt due
  SUCCEEDED --> [*]
  DEAD_LETTER --> RUNNING: admin retry
```
