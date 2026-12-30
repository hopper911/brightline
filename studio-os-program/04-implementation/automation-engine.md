# Automation engine

## Interfaces

| Function | Role |
| --- | --- |
| `publishBusinessEvent` | Persist outbox row |
| `claimPendingEvents` | Lease-safe claim |
| `processBusinessEvent` | Route + execute workflows |
| `executeAutomationRun` | Single workflow attempt |
| `retryAutomationRun` | Authorized manual retry |
| `processAutomationBatch` | Bounded batch |
| `getAutomationStatus` | Operational snapshot |

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> RUNNING
  RUNNING --> SUCCEEDED
  RUNNING --> RETRY_SCHEDULED
  RUNNING --> DEAD_LETTER
  RETRY_SCHEDULED --> PENDING
  SUCCEEDED --> [*]
  DEAD_LETTER --> PENDING: manual retry
```

One outbox event may create N `StudioAutomationRun` rows (`eventId:workflowId:vN` unique). Successful workflows are not re-executed when siblings fail.
