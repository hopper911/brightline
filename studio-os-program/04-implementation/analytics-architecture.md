# Analytics architecture

```mermaid
flowchart TB
  subgraph sources [Authoritative sources]
    L[StudioLead]
    P[StudioProject / Task / Schedule]
    M[StudioMedia]
    G[StudioGallery / Delivery]
    I[StudioInvoice]
    A[StudioAiExecution]
    O[DomainOutbox / StudioAutomationRun]
  end
  subgraph svc [lib/modules/analytics]
    R[metric-registry]
    D[date-ranges]
    C[domain calculators]
    Q[data-quality]
    S[service facade]
  end
  subgraph out [Consumers]
    UI[/admin/studio-analytics]
    API[/api/admin/studio-analytics]
    CSV[CSV export]
  end
  sources --> C
  R --> S
  D --> C
  C --> S
  Q --> S
  S --> UI
  S --> API
  S --> CSV
```

Read-only queries; no warehouse. Calculations live in services — UI does not reimplement formulas.
