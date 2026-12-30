# Bright Line ↔ Studio OS integration

**Date:** 2026-12-16  
**Pattern:** In-process domain call (modular monolith)

## Architecture

```mermaid
flowchart LR
  subgraph Public["Bright Line public site"]
    ContactForm["/contact"]
    ContactAPI["POST /api/contact"]
  end
  subgraph StudioOS["Studio OS admin"]
    CRMUI["/admin/studio-leads"]
    CRMAPI["/api/admin/studio-leads"]
  end
  subgraph Domain["Domain layer"]
    ContactSvc["contact service"]
    CrmSvc["CrmService"]
  end
  subgraph Data["Neon"]
    StudioLead["StudioLead"]
    Activity["StudioNotification lead.activity"]
    Legacy["Inquiry archive"]
  end

  ContactForm --> ContactAPI --> ContactSvc --> CrmSvc
  CrmSvc --> StudioLead
  CrmSvc --> Activity
  ContactSvc -.-> Legacy
  CRMUI --> CRMAPI --> CrmSvc
```

## Why not a separate CRM API product?

Day 2 architecture approved a modular monolith. Bright Line and Studio OS share the Next.js process and Prisma client. Server-to-server tokens are unnecessary and would add operational risk on Vercel Hobby.

## Security boundary

| Actor | Can create lead | Can list/read CRM | Can change status |
| --- | --- | --- | --- |
| Anonymous public | Yes (own inquiry only) | No | No |
| Admin cookie | Yes | Yes | Yes (lifecycle) |
| Client portal | No | No | No |

## Verification

- Unit/integration mocks: `createLeadFromPublicInquiry` persists + activity  
- Authz unit tests: client cannot write leads  
- Live browser SO-001: see `06-testing/SO-001-crm-verification.md` (manual when DB available)
