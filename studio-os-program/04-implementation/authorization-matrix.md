# Authorization matrix — Studio OS Day 11

Actors: **Visitor**, **Client (A)**, **Client (B unrelated)**, **Studio operator**, **Administrator**, **Automation**.

| Resource | Visitor | Client A | Client B → A’s resource | Operator | Admin | Automation |
| --- | --- | --- | --- | --- | --- | --- |
| Lead read/create/update | — / public create only | — | — | R/W | R/W | R/W limited |
| Client | — | Own read | Deny | R/W | R/W | R |
| Project / tasks | — | — | — | R/W | R/W | R/W limited |
| Assets | — | — | — | R/W | R/W | — |
| Gallery publish | — | — | — | Publish | Publish | — |
| Gallery read / select / approve | — | Own | **Deny** | R/W | R/W | — |
| Delivery download | — | Own package | **Deny** | R | R | — |
| Invoice read / PDF | — | Own (when issued) | **Deny** | R/W | R/W | — |
| AI execution | — | — | — | Retry/review | Full | — |
| Automation run retry | — | — | — | Retry | Retry | Internal |
| Analytics / CSV export | — | — | — | Export | Export | — |

## Verification

- Unit: `lib/modules/automation/day11.reliability.test.ts` cross-client deny  
- Unit: `lib/shared/authz/roles.test.ts`  
- DB: prior Day 6/7/8 unauthorized client reject cases  
- Browser SO-001 security steps: **blocked** pending auth fixture (Day 12)

## Diagram

```mermaid
flowchart LR
  Visitor -->|public inquiry| CRM
  Admin -->|session cookie| AdminAPI
  Operator -->|session cookie| AdminAPI
  ClientA -->|gallery session| ClientAPI
  ClientB -->|gallery session| ClientAPI
  AdminAPI --> AuthzMatrix
  ClientAPI --> AuthzMatrix
  AuthzMatrix -->|own gallery only| GalleryStore
  AuthzMatrix -->|deny cross-client| Deny
```
