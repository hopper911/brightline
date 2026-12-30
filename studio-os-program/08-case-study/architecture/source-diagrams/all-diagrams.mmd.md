# Studio OS — Mermaid source diagrams (Day 13)

Legend in notes: **I**=implemented · **L**=locally verified · **M**=mock · **P**=proposed · **D**=deferred

## 01 System context

```mermaid
flowchart LR
  Visitor[Public visitor] -->|inquiry| Web[Bright Line Next.js app I]
  Admin[Studio operator] --> Web
  Client[Client session] --> Web
  Web --> DB[(Neon studio-os-dev L)]
  Web -.->|P blocked| Obj[(Isolated object storage P)]
  Web -.->|M/D| OpenAI[OpenAI D]
  Web -.->|M/D| N8N[n8n D]
  Web -.->|D| Stripe[Stripe D]
  ProdDB[(Production Neon)] -.->|never used Day 3-13| Web
```

## 02 Containers

```mermaid
flowchart TB
  subgraph App[Next.js container I]
    Public[Public routes]
    AdminUI[Admin Studio OS UI]
    ClientUI[Client gallery/delivery]
    API[Route handlers]
    Modules[lib/modules domain services]
  end
  Public --> API --> Modules
  AdminUI --> API
  ClientUI --> API
  Modules --> Prisma[Prisma 5.22]
  Prisma --> PG[(PostgreSQL)]
  Modules --> Sharp[Sharp local I/L]
  Modules --> FS[Local storage root L]
```

## 03 Domain modules

```mermaid
flowchart LR
  CRM --> Onboard[Onboarding]
  Onboard --> Projects
  Projects --> Assets
  Projects --> Galleries
  Galleries --> Delivery
  Delivery --> Finance
  CRM --> AI[Studio AI M]
  CRM --> Auto[Automation]
  Galleries --> Auto
  Finance --> Auto
  Projects --> Analytics
  Finance --> Analytics
  Auto --> Notify[StudioNotification]
```

## 04 Business lifecycle

```mermaid
flowchart LR
  Inquiry --> Lead --> Qualify --> Convert --> Produce --> Review --> Deliver --> Invoice
  Qualify -.-> AIAssist[Mock AI assist M]
  Produce --> Assets
  Review --> Gallery
```

## 05 Lead conversion sequence

```mermaid
sequenceDiagram
  participant Op as Operator
  participant API as Convert API
  participant DB as Postgres
  Op->>API: convert QUALIFIED lead
  API->>DB: begin transaction
  DB-->>API: client + project + tasks (+ schedule)
  API->>DB: commit / outbox lead.converted
  API-->>Op: ids (idempotent on retry)
```

## 06 Database overview

```mermaid
erDiagram
  StudioLead ||--o| StudioClient : converts
  StudioClient ||--o{ StudioProject : owns
  StudioProject ||--o{ StudioMedia : has
  StudioMedia ||--o{ StudioMediaDerivative : has
  StudioProject ||--o{ StudioGallery : has
  StudioProject ||--o{ StudioInvoice : has
  DomainOutbox ||--o{ StudioAutomationRun : spawns
  StudioWebhookReplay ||--|| StudioWebhookReplay : unique_scope_event
  StudioIntegrationDelivery ||--|| StudioIntegrationDelivery : unique_key
```

## 07 Asset ingestion

```mermaid
flowchart TB
  LR[Lightroom export dir] --> CLI[studio-os-ingest CLI L]
  CLI --> Val[MIME magic path checks]
  Val --> Hash[contentSha256 idempotency]
  Hash --> DB[(StudioMedia PENDING→READY)]
  Val --> Sharp[THUMB + WEB_FULL]
  Sharp --> FS[Local storage L]
  FS -.->|P| Cloud[studio-os-dev-assets P]
```

## 08 Gallery approval

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Published: operator publish
  Published --> Selecting: client session
  Selecting --> Submitted: selections
  Submitted --> Approved: revision approve
  Submitted --> ChangesRequested: feedback
  ChangesRequested --> Published: republish
```

## 09 Secure delivery

```mermaid
flowchart LR
  Approved --> Pkg[Delivery package L]
  Pkg --> Token[Access token]
  Token --> DL[Authorized download]
  ClientB -->|deny| Pkg
  CloudDL[Cloud signed URL P] -.->|blocked| Pkg
```

## 10 AI HITL

```mermaid
flowchart TB
  Lead --> Gate{AI enabled?}
  Gate -->|no| Skip[No analysis]
  Gate -->|mock M| Mock[Mock provider]
  Gate -->|live D| Live[OpenAI D]
  Mock --> Exec[StudioAiExecution]
  Live --> Exec
  Exec --> Human[Human review required]
  Human -->|accept/edit/reject| CRM[No auto qualify]
```

## 11 Outbox

```mermaid
flowchart LR
  Domain[Domain service] --> OB[DomainOutbox PENDING]
  OB --> Claim[Lease claim]
  Claim --> Run[StudioAutomationRun]
  Run --> Handler[Registry workflow]
  Handler --> Effects[Notification / mock email / mock webhook]
```

## 12 Automation retry

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> RUNNING
  RUNNING --> SUCCEEDED
  RUNNING --> RETRY_SCHEDULED
  RUNNING --> DEAD_LETTER
  RETRY_SCHEDULED --> RUNNING
  DEAD_LETTER --> RUNNING: admin retry
```

## 13 BI data flow

```mermaid
flowchart TB
  Tables[(Studio OS tables)] --> Metrics[Metric registry]
  Metrics --> Dash[/admin/studio-analytics]
  Metrics --> CSV[CSV export]
  Finance[Finance scan] --> Completeness{truncated?}
  Completeness -->|yes| Flag[INCOMPLETE note]
  TEST[TEST invoices] -->|excluded| BusinessTotals
```

## 14 Security boundaries

```mermaid
flowchart TB
  subgraph Public
    Contact[Inquiry API]
    Health[/api/studio-os/health]
  end
  subgraph Admin
    AdminAPI[/api/admin/*]
    StudioAPI[/api/studio/*]
  end
  subgraph Client
    GalleryAPI[studio-gallery session]
    DeliveryAPI[delivery token]
  end
  AdminAPI --> Authz[Authz matrix]
  GalleryAPI --> Authz
  DeliveryAPI --> Authz
```

## 15 Environment separation

```mermaid
flowchart LR
  Dev[studio-os-dev L] 
  Staging[Preview staging P]
  Prod[Production Neon / brightline-images]
  Dev -.->|guard blocks| Prod
  Staging -.->|must not inherit| Prod
```

## 16 Release architecture

```mermaid
flowchart TB
  Code[Uncommitted feature branch] --> Checkpoint[Git checkpoint P]
  Checkpoint --> CI[GitHub Actions P]
  CI --> Preview[Protected Vercel preview P]
  Local[/tmp clean build L] --> Demo[Local demonstration L]
  Preview --> Smoke[Staging smoke P]
  Smoke -.->|NO-GO| ProdDeploy[Production]
```
