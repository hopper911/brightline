# CRM business workflow — Bright Line Photography

```mermaid
flowchart TD
  A[Customer inquiry on website] --> B[Server validation]
  B --> C{Valid?}
  C -->|No| D[Actionable error]
  C -->|Yes| E[Create StudioLead NEW]
  E --> F[Record lead.created activity]
  F --> G[Confirm to customer]
  G --> H[Operator reviews in Studio OS]
  H --> I[Contacted REVIEWED]
  I --> J[Qualification notes + priority]
  J --> K{Fit?}
  K -->|No| L[LOST]
  K -->|Yes| M[QUALIFIED]
  M --> N[Day 5: Client + Project]
```

## Categories supported

1. Architecture / real estate  
2. Campaign / advertising  
3. Corporate / executive  

## Operator actions (Day 4)

- Search / filter leads  
- Mark contacted  
- Add internal notes  
- Schedule follow-up  
- Mark qualified or lost  
- Inspect activity history  

Conversion onboarding is prepared but reserved for Day 5.
