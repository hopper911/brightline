# Target architecture — Studio OS

**Status:** Proposed (Day 2)  
**Evidence:** Day 1 discovery + locked decisions in plan ADR set.

## Business intent

Unify Bright Line’s inquiry→delivery→invoice operations inside one maintainable system without replacing the production marketing site or inventing unnecessary infrastructure.

## Style

**Modular monolith** on the existing Next.js App Router deployable (`brightline`). Public marketing and Studio OS share one Vercel project; domains are separated by **module boundaries**, not separate production apps.

## Logical layers

```mermaid
flowchart TB
  subgraph presentation [Presentation]
    PublicUI[Public_marketing]
    AdminUI[Admin_Mission_Control]
    StudioUI[Studio_ops]
    AcctUI[Accountant]
    ClientUI[Client_portal]
  end
  subgraph application [Application]
    Actions[Server_actions_and_route_handlers]
    Orchestration[Use_case_orchestration]
  end
  subgraph domain [Business_domain]
    Mods[CRM_Onboarding_Projects_DAM_Client_Finance_Automation_AI_BI]
  end
  subgraph data [Data_access]
    PrismaDAL[Prisma_repositories]
  end
  subgraph integration [Integration]
    Adapters[R2_Stripe_Email_OpenAI_n8n_Sheet_Airtable]
  end
  subgraph infra [Infrastructure]
    Neon[(Neon)]
    R2[(R2)]
    Vercel[Vercel]
    Tools[Local_tools_watcher]
  end
  subgraph security [Security_observability]
    Authz[Auth_CSRF_MIME_SSRF]
    Obs[Sentry_logs_correlation]
  end
  presentation --> application --> domain --> data --> Neon
  domain --> integration --> Adapters
  Adapters --> R2
  Adapters --> Neon
  Tools --> R2
  security --> presentation
  security --> application
  Obs --> Vercel
```

| Layer | Responsibilities | Depends on |
| --- | --- | --- |
| Presentation | UI routes, forms, read models | Application, Security |
| Application | HTTP/RSC orchestration, DTOs | Domain, Security |
| Business domain | Invariants, state machines, services | Data, Integration (via ports) |
| Data access | Prisma queries, transactions | Neon |
| Integration | External adapters | Infra secrets, rate limits |
| Infrastructure | Hosting, storage, local workers | Cloud vendors |
| Security & observability | Authn/z, CSRF, MIME, SSRF, audit, Sentry | All layers |

## Technology decisions

| Technology | Decision | Business need | Justification | Alternatives | Complexity | Cost | Security | Stage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Next.js + React + TS | **Keep** | Single product surface | Already production | Separate Studio app | Low | Hobby Vercel | CSP/proxy | Now |
| Tailwind | **Keep** | Consistent UI | Existing | Rewrite CSS | Low | — | — | Now |
| Prisma + Neon | **Keep / SoT** | Canonical data | 87 models exist | Airtable SoT | Med (consolidate) | Neon plan | Isolation | Day 3+ |
| Cloudflare R2 | **Keep** | Media bytes | Working DAM | S3/Blob | Low | R2 + transfer | Signed URLs | Now |
| Vercel + GH Actions | **Keep** + gate migrate | Deploy | Existing | Other hosts | Low | Hobby limits | Migrate gate | Day 2–3 docs |
| Admin HMAC / client tokens | **Keep bridge** | Access | Working | Full PlatformUser cutover | High if rewrite | — | Dualism risk | Gradual |
| OpenAI | **Keep** + human gate | Copy/briefs | `lib/ai` exists | Manual only | Med | Token spend | PII scrub | Day 8 |
| Zod | **Keep** | Contracts | Already used | Manual validation | Low | — | Input safety | Day 3+ |
| n8n | **Adapter only** | External automation | ops/n8n packs | In-app only | Med | n8n host | Bearer scope | Day 9 |
| Stripe | **Keep** | Payments | Invoice fields + webhook | Manual invoice | Med | Fees | Webhook verify | Day 7 |
| Resend/SMTP-IMAP | **Keep** | Comms | Present | Single provider later | Med | — | Secrets | Ongoing |
| Vitest + Playwright | **Keep / expand** | QA | ~300 unit; thin e2e | — | Med | CI time | Authz tests | Day 12 |
| Sentry | **Keep** | Errors | SDK present | Logs only | Low | Sentry tier | No secrets in events | Day 11 |
| Message broker | **Reject** | — | Overkill | Outbox table | — | — | — | Deferred |
| Desktop Studio OS | **Freeze** | — | Divergent Next 15 | Merge features into `/studio` | High | Dual deploy | Shadow envs | Post-MVP |

## Current vs proposed (summary)

- **Current:** Modular monolith with dual SoT, dual models, sidecar watcher/n8n.  
- **Proposed:** Same monolith; Neon `Studio*` owns ops; adapters for Airtable/Sheet/n8n; `StudioGallery` client path; in-process events + optional outbox; local DAM processing retained.

See also Day 1 `current-architecture.md` / `proposed-architecture.md` (preliminary). This document is the Day 2 authoritative target.
