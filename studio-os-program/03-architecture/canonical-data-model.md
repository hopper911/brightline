# Canonical data model — Studio OS

**Authoritative ops/CMS store:** Neon PostgreSQL via Prisma.  
**Authoritative media bytes:** Cloudflare R2.  
**Non-authoritative:** Google Sheet ingest ledger; Airtable (adapter); n8n execution history.

## Entity catalog

| Logical entity | Existing Prisma model | Purpose | Owner module | PK | Required fields (min) | Relationships | Lifecycle | Authz boundary | Retention |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| User | `PlatformUser` (+ admin env actor) | Identity | Platform | id | email/status | Memberships | active/disabled | self + admin | Long |
| Role | `PlatformMembership` + accountant perms | RBAC | Platform | id | role rank | Tenant, User | — | admin | Long |
| Lead | **`StudioLead`** (canonical); `Lead` legacy | Demand | CRM | id | status, contact | Client?, Project?, Lead? | see state machine | admin/studio | Business |
| Contact | fields on StudioLead/StudioClient | People | CRM/Onboarding | — | name, email | — | — | staff | Business |
| Client | **`StudioClient`** | Customer | Onboarding | id | name, email | Projects, Invoices | active/archived | staff; client sees self | Business |
| Proposal | `GeneratedDocument` / templates | Offer | Onboarding | id | clientId, status | Client | draft/sent/signed | staff | Business |
| Project | **`StudioProject`** | Job | Projects | id | clientId?, status, slug? | Tasks, Media, Galleries | see SM | staff; automation | Business |
| Task | `StudioTask` | Work item | Projects | id | projectId, status | Project | open/done | staff | Business |
| Schedule | `StudioScheduleEvent` | Booking | Projects | id | projectId, startsAt | Project | scheduled/done | staff | Business |
| Gallery | **`StudioGallery`** | Review set | ClientExp | id | projectId, status | Media join | draft/published/closed | client token | Business |
| Asset | **`StudioMedia`** | Media metadata | DAM | id | r2Key, projectId? | Project, Gallery | active/archived | staff | Align R2 lifecycle |
| AssetVersion | *propose* `StudioMediaVersion` or key suffix | Derivatives | DAM | id | assetId, kind, key | Asset | — | staff | Same |
| Approval | selections + package feedback + signatures | Decision | ClientExp | composite | galleryId/item | Gallery/Package | pending/approved | client+staff | Business |
| Invoice | `StudioInvoice` | Bill | Finance | id | clientId, status, totals | LineItems, Payments | see SM | staff/accountant | Legal |
| Payment | `StudioPayment` | Cash | Finance | id | invoiceId, amount, status | Invoice | pending/succeeded | staff/accountant | Legal |
| Notification | `StudioNotification` | Alerts | Automation | id | type, payload | — | unread/read | recipient | Short |
| BusinessEvent | *propose* outbox / event log | Integration | Automation | id | type, payload, status | — | pending/processed | system | Short–Med |
| AutomationRun | `AutomationRun` | Run record | Automation | id | status | — | see SM | staff | Med |
| AIExecution | `AiInvocation` / `AiGeneration` | AI audit | Intelligence | id | status, model | — | proposed/approved | staff | Med |
| AuditLog | Platform/Accountant/Document/Package logs | Trace | Platform | id | actor, action | — | immutable | admin | Long |

## Indexes / uniqueness (proposed emphasis)

- `StudioProject.slug` unique when public.  
- `StudioMedia.r2Key` unique per vault.  
- `StudioLead` email+createdAt lookup index.  
- Invoice Stripe session/intent unique where set.  
- Gallery/package access tokens unique + hashed at rest if not already.

## ER (canonical target)

```mermaid
erDiagram
  PlatformUser ||--o{ PlatformMembership : has
  StudioLead }o--o| StudioClient : converts_to
  StudioClient ||--o{ StudioProject : owns
  StudioProject ||--o{ StudioTask : has
  StudioProject ||--o{ StudioScheduleEvent : has
  StudioProject ||--o{ StudioMedia : has
  StudioProject ||--o{ StudioGallery : has
  StudioGallery ||--o{ StudioGalleryMedia : contains
  StudioMedia ||--o{ StudioGalleryMedia : appears_in
  StudioClient ||--o{ StudioInvoice : billed
  StudioInvoice ||--o{ StudioInvoiceLineItem : lines
  StudioInvoice ||--o{ StudioPayment : pays
  StudioProject ||--o{ DeliveryPackage : delivers
  StudioLead ||--o{ AiInvocation : may_trigger
  AutomationRun }o--|| StudioProject : optional_ref
```

## SoT policy

| Domain | SoT | Adapter |
| --- | --- | --- |
| Leads/Clients/Projects/Finance/Galleries | Neon Studio* | Airtable via n8n optional |
| Media bytes | R2 | — |
| Ingest operator ledger | Sheet (non-authoritative) | Watcher |
| Published marketing case study | Neon StudioProject/Work | Public routes |

## Legacy dual models

Retain tables until backfill complete; application writes prefer Studio*. Read façades may dual-read during transition.
