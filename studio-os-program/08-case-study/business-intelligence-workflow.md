# Business intelligence workflow

```mermaid
sequenceDiagram
  participant Op as Operator
  participant UI as /admin/studio-analytics
  participant S as Analytics service
  participant DB as studio-os-dev Postgres
  Op->>UI: Select preset / section
  UI->>S: getFullAnalyticsBundle / domain report
  S->>DB: Bounded aggregates
  DB-->>S: Counts / sums
  S-->>UI: Metrics + definitions + banner
  Op->>UI: Export CSV
  UI->>S: buildExportDocument
  S-->>Op: text/csv (formula-safe)
```
