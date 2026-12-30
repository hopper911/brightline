# Proposed system architecture (preliminary)

**Decision:** Modular monolith centered on existing `brightline` Next.js app.  
**Not:** greenfield microservices or replacing production with Desktop `studio-os-standalone`.

## Principles

- Domain modules with clear boundaries inside one deployable.
- Neon as authoritative ops + CMS SoT; adapters for Airtable/Sheet/n8n.
- R2 remains media byte store.
- Secure-by-default (frozen CSRF/MIME/SSRF).
- Human approval gates for AI and publishing.
- Defer SaaS multi-tenancy billing; keep Platform* as foundation only.

## Module map

| # | Module | Reuse | Action |
| --- | --- | --- | --- |
| 1 | CRM | StudioLead, StudioClient | Consolidate; deprecate dual Lead/Client |
| 2 | Client onboarding | Forms/docs | Keep; wire to StudioClient |
| 3 | Project orchestration | StudioProject, tasks, stages | SoT in Neon |
| 4 | DAM | R2 + StudioMedia | Keep watcher; attach to projects |
| 5 | Client collaboration | StudioGallery + delivery packages | Prefer Studio* over legacy Gallery |
| 6 | Financial ops | StudioInvoice, Stripe, accountant | Keep |
| 7 | Workflow automation | n8n adapters | Thin HTTP; no dual write without sync |
| 8 | Applied AI | lib/ai | Keep with approval UX |
| 9 | BI | AnalyticsSnapshot | Instrument metrics later |
| 10 | Infra/security | proxy, truth, CI | Harden migrate gates |

## Repositories

| Tree | Disposition |
| --- | --- |
| `brightline` + `tools` | **Remain** canonical |
| `docs/studio-os`, `ops/n8n` | Remain as runbooks/adapters |
| Desktop studio-os-standalone / Studio 0S | **Retire or freeze** after feature parity check |
| MiroTech product repos | Out of scope |

## Diagram 2 — proposed system architecture

```mermaid
flowchart TB
  subgraph actors [Actors]
    Owner[Owner]
    Client[Client]
    Acct[Accountant]
    Automations[n8n_optional]
  end

  subgraph studioOS [Studio_OS_Modular_Monolith]
    CRM[CRM]
    Onboard[Onboarding]
    Projects[Project_Orchestration]
    DAM[DAM]
    Collab[Client_Collaboration]
    Finance[Finance]
    AI[Applied_AI]
    BI[Business_Intelligence]
    Sec[Security_Identity]
  end

  subgraph stores [Stores]
    Neon[(Neon_SoT)]
    R2[(R2)]
  end

  subgraph adapters [Adapters]
    SheetAd[Sheet_ingest_adapter]
    ATAd[Airtable_read_adapter]
    StripeAd[Stripe]
    EmailAd[Email]
  end

  Owner --> CRM
  Owner --> Projects
  Owner --> DAM
  Client --> Collab
  Acct --> Finance
  Automations --> Projects
  CRM --> Neon
  Projects --> Neon
  DAM --> R2
  DAM --> Neon
  Collab --> Neon
  Finance --> Neon
  Finance --> StripeAd
  SheetAd --> DAM
  ATAd --> Projects
  AI --> Projects
  Sec --> CRM
```

## Decisions requiring validation

1. Confirm Neon over Airtable as ops SoT.
2. Confirm StudioGallery vs legacy Gallery for client selects.
3. Confirm retirement timeline for standalone Studio OS UI.
