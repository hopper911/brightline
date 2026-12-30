# Business event architecture

## Envelope (schemaVersion 1)

| Field | Purpose |
| --- | --- |
| `eventType` | Catalogued business event |
| `entityType` / `entityId` | Aggregate reference |
| `occurredAt` | ISO timestamp |
| `correlationId` | Cross-service trace |
| `causationId` | Optional parent event |
| `idempotencyKey` | Publish dedupe |
| `producingModule` | Source module |
| `payload` | Minimal references only |

Implemented in `brightline/lib/modules/automation/events/contracts.ts` (Zod).

## Day 9 event types

`lead.created` · `lead.qualified` · `lead.converted` · `lead.follow_up_due` · `asset.ready` · `gallery.approved` · `invoice.issued` · `ai.analysis_completed`

## Publish path

```mermaid
sequenceDiagram
  participant S as Business service
  participant DB as Postgres (dev)
  participant O as DomainOutbox
  S->>DB: Business write
  S->>O: publishBusinessEvent (same tx when possible)
  Note over O: status=PENDING, unique idempotencyKey
```

Activity history remains `StudioNotification` (ADR-011). Outbox is delivery, not the activity log.
