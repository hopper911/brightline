# Module dependency matrix

**Convention:** Row depends on column = `D`. Empty = no dependency. Platform is depended on by all application modules. BI is read-only consumer (R). Automation and AI may consume events from producers without owning their data (E).

## Matrix

| Module | Platform | CRM | Onboarding | Projects | DAM | ClientExp | Finance | Automation | AI | BI |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Platform | — | | | | | | | | | |
| CRM | D | — | | | | | | E | E | |
| Onboarding | D | D | — | | | | | E | | |
| Projects | D | | D | — | | | | E | E | |
| DAM | D | | | D | — | | | E | | |
| ClientExp | D | | | D | D | — | | E | | |
| Finance | D | | D | D | | D | — | E | | |
| Automation | D | E | E | E | E | E | E | — | | |
| AI | D | D | | D | | | | | — | |
| BI | D | R | R | R | R | R | R | R | R | — |

## Allowed direction (DAG)

```mermaid
flowchart TB
  Platform[Platform]
  CRM[CRM]
  Onboard[Onboarding]
  Projects[Projects]
  DAM[DAM]
  Client[ClientExperience]
  Finance[Finance]
  Auto[Automation]
  AI[AppliedAI]
  BI[BI]
  Platform --> CRM
  Platform --> Onboard
  Platform --> Projects
  Platform --> DAM
  Platform --> Client
  Platform --> Finance
  Platform --> Auto
  Platform --> AI
  Platform --> BI
  CRM --> Onboard
  Onboard --> Projects
  Projects --> DAM
  Projects --> Client
  Projects --> Finance
  DAM --> Client
  Client --> Finance
  CRM -.->|events| Auto
  Projects -.->|events| Auto
  DAM -.->|events| Auto
  Client -.->|events| Auto
  Finance -.->|events| Auto
  CRM --> AI
  Projects --> AI
  CRM -.-> BI
  Projects -.-> BI
  Finance -.-> BI
```

## Forbidden

- Finance → CRM (use events / shared read models)  
- DAM → Onboarding  
- BI → any write into domain modules  
- Automation owning `StudioProject` rows except via Projects API  
- Circular `Projects ↔ ClientExp` writes: ClientExp may update selections; project status changes go through Projects service

## Circularity check

Day 2 review: **no cycles** in the allowed DAG above.
