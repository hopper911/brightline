# Lifecycle state machines

Statuses below are **canonical targets**. Map existing Prisma enums onto these; reject illegal transitions in domain services.

## Lead (`StudioLead`)

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> QUALIFYING
  QUALIFYING --> QUALIFIED
  QUALIFYING --> DECLINED
  QUALIFIED --> CONVERTED
  DECLINED --> [*]
  CONVERTED --> [*]
  NEW --> DECLINED: spam
```

| From | To | Allowed | Reject |
| --- | --- | --- | --- |
| NEW | QUALIFYING, DECLINED | Yes | CONVERTED |
| QUALIFIED | CONVERTED | Yes | NEW |
| DECLINED | QUALIFYING | Yes (reopen) | CONVERTED direct |

## Project (`StudioProject`)

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> ACTIVE
  ACTIVE --> SCHEDULED
  SCHEDULED --> IN_PRODUCTION
  IN_PRODUCTION --> ASSETS_READY
  ASSETS_READY --> CLIENT_REVIEW
  CLIENT_REVIEW --> DELIVERED
  DELIVERED --> CLOSED
  DRAFT --> CANCELLED
  ACTIVE --> CANCELLED
  CANCELLED --> [*]
  CLOSED --> [*]
```

Illegal: DELIVERED → DRAFT; CLOSED → ACTIVE without admin override event.

## Asset (`StudioMedia`)

`UPLOADING → AVAILABLE → ATTACHED → ARCHIVED`  
Reject: ARCHIVED → UPLOADING without new object version.

## Approval (`StudioApproval`)

`PENDING → APPROVED | REJECTED | CHANGES_REQUESTED`  
`CHANGES_REQUESTED → PENDING`  
Reject: APPROVED → PENDING without compensating audit.

## Invoice (`StudioInvoice`)

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> SENT
  SENT --> PARTIALLY_PAID
  SENT --> PAID
  PARTIALLY_PAID --> PAID
  DRAFT --> VOID
  SENT --> VOID
  PAID --> [*]
  VOID --> [*]
```

Reject: PAID → VOID without credit note flow (out of sprint).

## AutomationRun

`QUEUED → RUNNING → SUCCEEDED | FAILED`  
`FAILED → QUEUED` (retry, max attempts)  
`FAILED → DEAD`  
Reject: SUCCEEDED → RUNNING.

## Traceability

Every transition writes: actor, from, to, correlationId, timestamp (PlatformAuditEvent or domain history).
