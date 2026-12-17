# Lead lifecycle — Day 4

## Conceptual ↔ Prisma `LeadStatus`

| Conceptual | Prisma |
| --- | --- |
| NEW | `NEW` |
| CONTACTED | `REVIEWED` |
| QUALIFIED | `QUALIFIED` |
| CONVERTED | `WON` |
| LOST | `LOST` |

Additional operational states retained: `FOLLOW_UP_NEEDED`, `PROPOSAL_PENDING`, `ARCHIVED`.

## Transition graph

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> REVIEWED: contact
  NEW --> QUALIFIED: fast-qualify
  NEW --> FOLLOW_UP_NEEDED
  NEW --> LOST
  NEW --> ARCHIVED
  REVIEWED --> QUALIFIED
  REVIEWED --> FOLLOW_UP_NEEDED
  REVIEWED --> PROPOSAL_PENDING
  REVIEWED --> LOST
  QUALIFIED --> PROPOSAL_PENDING
  QUALIFIED --> WON: convert (Day 5)
  QUALIFIED --> FOLLOW_UP_NEEDED
  QUALIFIED --> LOST
  FOLLOW_UP_NEEDED --> REVIEWED
  FOLLOW_UP_NEEDED --> QUALIFIED
  FOLLOW_UP_NEEDED --> PROPOSAL_PENDING
  FOLLOW_UP_NEEDED --> LOST
  PROPOSAL_PENDING --> WON
  PROPOSAL_PENDING --> FOLLOW_UP_NEEDED
  PROPOSAL_PENDING --> LOST
  LOST --> REVIEWED: reopen
  WON --> ARCHIVED
  LOST --> ARCHIVED
  ARCHIVED --> [*]
```

## Enforcement

`assertLeadTransition` in `lib/shared/lifecycle/assert-transition.ts` — used by `CrmService.updateLeadStatus` and admin `PATCH /api/admin/studio-leads/:id`.

Same-status updates are allowed (no-op transition).

## Conversion policy (Day 4)

UI Convert action requires `QUALIFIED`. Full atomic client/project orchestration is Day 5 scope (existing convert endpoint preserved).
