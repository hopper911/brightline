# Event-driven business workflow (Studio OS)

```mermaid
flowchart TB
  subgraph producers [Business modules]
    CRM[CRM / Convert]
    GAL[Galleries]
    AI[Studio AI]
    FIN[Finance]
  end
  subgraph core [Automation core]
    O[(DomainOutbox)]
    E[Processing engine]
    R[Workflow registry]
    RUN[(StudioAutomationRun)]
    N[StudioNotification]
  end
  subgraph adapters [Safe adapters]
    EM[Email mock]
    WH[Webhook / n8n mock]
  end
  CRM --> O
  GAL --> O
  AI --> O
  FIN --> O
  O --> E
  E --> R
  R --> RUN
  RUN --> N
  RUN --> EM
  RUN --> WH
```

Manual operator steps remain authoritative for qualification, conversion eligibility, gallery approval, delivery publication, and invoice payment.
