# Current business workflow

Maps the photography business lifecycle against systems found in the Brightline monorepo and Studio OS docs.

## Lifecycle stages

| # | Stage | Objective | Current process | Stakeholder | Application / system | Inputs | Outputs | Manual | External deps | Bottleneck | Automation opportunity | Failure scenarios | Class |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Customer acquisition | Attract qualified commercial leads | SEO landing pages, Work, Services, Journal | Owner / marketing | Public Next.js site | Organic/referral traffic | Page views, brand awareness | Content publishing | Vercel CDN, R2 media | Content ops time | AI copy assist (exists) | Broken covers / unpublished posts | [Fact] routes + journal standards |
| 2 | Customer inquiry | Capture contact intent | Contact form + Turnstile | Prospect | `/contact` + `/api/contact` | Form fields | `ContactMessage` / email notify | Review inbox | Resend, Turnstile | Slow email triage | Lead → StudioLead bridge | Spam, missing notify email | [Fact] env + models |
| 3 | Lead qualification | Decide fit / next step | Admin leads UI; StudioLead model; Airtable projects | Owner | `/admin` leads, Airtable | Inquiry content | Qualified / declined | Owner judgment | Airtable | Dual CRM (Neon vs Airtable) | Unified lead scoring (AI partial) | Duplicate leads across systems | [Assumption] dual path not auto-synced |
| 4 | Proposal generation | Scope and price | Document templates / GeneratedDocument; service templates | Owner | Contracts/forms models + admin | Brief, rates | Proposal/contract PDF | Drafting | — | Template maturity unknown | AI brief → proposal | Wrong scope locked in | [Assumption] usage unverified |
| 5 | Client onboarding | Establish client record | `StudioClient` / legacy `Client`; forms | Owner + client | Studio + `/client` forms | Signed docs, contacts | Client record | Data entry | Email | Fragmented Client vs StudioClient | Single client SoT | Missing permissions | [Fact] dual models |
| 6 | Project creation | Open job | Admin/Studio create; or n8n `POST /api/projects/create` | Owner / automation | StudioProject, Airtable | Client, pillar, brief | Draft project | Status sync AT↔Neon | n8n Bearer auth | Two sources of operational truth | Prefer Neon SoT + AT adapter | Draft without media | [Fact] overview.md |
| 7 | Scheduling | Book shoot | `StudioScheduleEvent`, Calendly public URL | Owner + client | Studio calendar; Calendly | Availability | Event | Calendar double-entry | Calendly | Calendly not deep-integrated | Sync Calendly webhooks | Double-book | [Assumption] Calendly link only |
| 8 | Photography production | Capture assets | On-location shoot | Photographer | Offline / camera | Shot list | RAW/exports | Fully manual | — | N/A | Shot-list from brief AI | Missed deliverables | [Assumption] |
| 9 | Digital asset ingestion | Land web-ready files | Lightroom export → watcher → R2 + Sheet | Photographer / ops | `tools/upload-watcher.mjs`, Apps Script | Disk exports | R2 keys, sheet rows | Start LaunchAgent / watch folder | Google Sheet, R2 | Watcher not started | Always-on agent + alerts | Partial upload, formula clobber risk | [Fact] pipeline docs |
| 10 | Image processing | WebP full/thumb | Sharp in tools / process scripts | Local tooling | `tools/*`, sharp | Source images | Processed keys | Script flags | — | CPU on laptop | Batch cloud workers (deferred) | Corrupt export | [Fact] |
| 11 | Client gallery creation | Private review set | Legacy `Gallery*` and/or `StudioGallery*` | Owner | Admin galleries / studio media | Selected images | Access tokens | Curate selects | R2 | Dual gallery models | Standardize on StudioGallery | Wrong token scope | [Fact] schema |
| 12 | Client review & approval | Selections / feedback | Favorites, selections, delivery package feedback | Client | `/client`, package tokens | Gallery view | Selections | Client follow-up | Email | Approval SLA not instrumented | Notifications + reminders | Expired token | [Fact] models |
| 13 | Final asset delivery | Deliver finals | DeliveryPackage / final-package / package routes | Owner | Token URLs, email | Approved set | Downloadable package | Package assembly | R2, email | Manual package build | Automate from selections | Expired final package | [Fact] |
| 14 | Invoicing | Bill client | `StudioInvoice` + Stripe fields | Owner / accountant | Studio finance, Stripe | Line items | Invoice + checkout | Create invoice | Stripe | Status sync webhook | Auto-invoice on delivery | Webhook miss | [Fact] |
| 15 | Payment tracking | Confirm cash | `StudioPayment`, Stripe webhook, accountant portal | Accountant / owner | `/accountant`, `/api/stripe/webhook` | Stripe events | Paid status | Reconciliation | Stripe | Ledger adjustments manual | Auto ledger | Failed webhook | [Fact] |
| 16 | Business performance reporting | Operate business | AnalyticsSnapshot, admin reports, accountant reports | Owner | Admin/studio/accountant UIs | Ops events | Snapshots / reports | Interpretation | Plausible/GA optional | No verified KPI dashboards | BI module Day 10 | Stale snapshots | [Assumption] |

## Mermaid — current operational workflow

```mermaid
flowchart TB
  subgraph acquire [Acquisition]
    Site[Public_site]
    Contact[Contact_form]
    Site --> Contact
  end

  subgraph qualify [Qualification]
    LeadNeon[Lead_or_StudioLead]
    Airtable[(Airtable_Projects)]
    Contact --> LeadNeon
    LeadNeon -.->|Assumption_manual| Airtable
  end

  subgraph produce [Production]
    Shoot[On_location_shoot]
    LR[Lightroom_export]
    Watch[upload_watcher]
    R2[(Cloudflare_R2)]
    Sheet[(Google_Sheet)]
    Shoot --> LR --> Watch --> R2
    Watch --> Sheet
  end

  subgraph publish [Studio_OS_publish]
    N8N[n8n]
    ProjAPI["api_projects"]
    StudioProj[(StudioProject)]
    Airtable <--> N8N
    N8N --> ProjAPI --> StudioProj
  end

  subgraph deliver [Client_and_finance]
    Gallery[Gallery_or_StudioGallery]
    Package[DeliveryPackage]
    Invoice[StudioInvoice]
    Stripe[Stripe]
    R2 --> Gallery --> Package
    Package --> Invoice --> Stripe
  end

  LeadNeon --> Shoot
  StudioProj -.->|manual_attach| R2
```

## Owner validation questions

1. Is Airtable still the operational source of truth for jobs, or has Neon Studio become primary?
2. Which gallery system is used for client selects today (legacy Gallery vs StudioGallery)?
3. Is the Lightroom watcher running continuously in production ops?
4. Are Stripe invoices the exclusive billing path?
5. What is the target lead response SLA?
