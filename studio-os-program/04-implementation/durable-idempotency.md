# Durable idempotency — Day 11

## Problem

Process-local `Set` dedupe for webhooks and mock adapters does not survive restarts or multi-worker concurrency.

## Solution

### StudioWebhookReplay

- Unique `(scope, eventId)`
- Record **after** HMAC signature + timestamp validation succeeds
- Replay → `accepted: false` without re-processing

### StudioIntegrationDelivery

- Unique `idempotencyKey`
- Channels: `email`, `webhook`, `notification`, …
- Atomic create; duplicate → treat as already delivered

### Existing durable keys (retained)

- `DomainOutbox.idempotencyKey`
- `StudioAutomationRun.idempotencyKey` = `{eventId}:{workflowId}:v{version}`
- CRM / convert / asset content-hash idempotency (Days 5–6)

## Replay vs business idempotency

| Concern | Mechanism |
| --- | --- |
| Provider delivers same webhook twice | `StudioWebhookReplay` |
| Same business effect (email/notification) retried | `StudioIntegrationDelivery` / run uniqueness |
| Same lead inquiry twice | CRM idempotency key |

## Unavoidable uncertainty

If an external provider accepts a call but the response is lost before recording delivery, at-least-once may produce a duplicate external side effect. Studio OS does **not** claim exactly-once external delivery.

## Diagram

```mermaid
sequenceDiagram
  participant P as Provider
  participant API as Studio OS
  participant DB as Postgres
  P->>API: POST webhook + sig + eventId
  API->>API: verify signature/timestamp
  alt invalid
    API-->>P: 401/400
  else valid
    API->>DB: INSERT StudioWebhookReplay
    alt unique ok
      API->>API: process
      API-->>P: 200
    else duplicate
      API-->>P: 200 replay ignored
    end
  end
```

## Tests

- Unit: claim/replay mocks  
- DB: concurrent 8-way delivery claim → exactly one created  
- DB: invalid signature never inserts replay row
