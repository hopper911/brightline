# Database audit

**Schema:** `/Users/kiril/Desktop/brightline/brightline/prisma/schema.prisma`  
**Provider:** PostgreSQL (`DATABASE_URL`, `DIRECT_URL`) — Neon-style [Fact]  
**Model count:** **87** models [Fact]

## Entity coverage

| Desired entity | Existing model(s) | PK / IDs | Key relationships | Ownership | Lifecycle / notes | Access | Integrity risks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Users | `PlatformUser`, admin via env code (not User table), `AccountantAccess` | cuid/uuid patterns | Memberships, legacy identity links | Platform / admin | Partial RBAC | lib/platform, admin-session | Dual identity |
| Leads | `Lead`, `StudioLead`, `Inquiry`, `ContactMessage` | ids | StudioLead → Lead/Client/Project | Marketing vs Studio | Fragmented | admin APIs | Duplicate CRM |
| Clients | `Client`, `StudioClient` | ids | Projects, invoices | Ops | Dual | studio/admin | Fragmented customer |
| Contacts | via Client/StudioClient fields; email threads | — | StudioEmail* | Ops | — | email libs | — |
| Projects | `Project`, `StudioProject`, `WorkProject`, `PortfolioProject`, `DesignProject` | ids/slugs | Media, tasks, galleries | CMS vs ops | Multiple status enums | many APIs | **Severe duplication** |
| Tasks | `StudioTask` | id | StudioProject | Studio ops | statuses | studio API | — |
| Schedules | `StudioScheduleEvent` | id | project | Studio | — | studio | Calendly not linked in DB |
| Galleries | `Gallery*`, `StudioGallery*` | id/slug | images/media, tokens | Client delivery | Dual systems | client/admin | Isolation risk if wrong model |
| Assets | `MediaAsset`, `StudioMedia`, `PlatformAsset`, Portfolio/Work media | id + R2 keys | projects | Media | — | R2 + Prisma | Key drift |
| Approvals | Gallery selections/favorites; DeliveryPackage feedback; DocumentSignature | — | gallery/package/docs | Client | — | client APIs | Incomplete unified approval |
| Invoices | `StudioInvoice` + line items | id | client, Stripe ids | Finance | StudioInvoiceStatus | stripe + studio | Webhook lag |
| Payments | `StudioPayment` | id | invoice | Finance | PaymentStatus | accountant | — |
| Notifications | `StudioNotification` | id | — | Ops | — | studio | Delivery unverified |
| Activity / audit | `PlatformAuditEvent`, `AccountantAuditLog`, `DocumentAuditLog`, `GalleryAccessLog`, `PackageAccessLog` | — | — | Security | — | various | Incomplete unified audit |
| Automation | `AutomationRun`, `AutomationRule`, `PlatformJob` | — | — | Automation | — | cron/jobs | — |

## Authoritative sources of truth (current vs recommended)

| Domain | Current (documented/observed) | Recommended |
| --- | --- | --- |
| Published case studies | Neon `StudioProject` / Work | Neon Studio* |
| Ops project status | Airtable (docs) **and** Neon | **Neon StudioProject** as SoT; Airtable adapter optional |
| Media bytes | R2 | R2 |
| Media ledger (ingest) | Google Sheet + Neon media rows | Neon media + Sheet as ops view (non-authoritative) |
| Clients | Dual Client/StudioClient | **StudioClient** |
| Galleries | Dual | Choose **StudioGallery** or migrate legacy |
| Identity | Admin cookie + PlatformUser | Consolidate to Platform identity with admin bridge |

## Verified ER (simplified)

```mermaid
erDiagram
  StudioClient ||--o{ StudioProject : has
  StudioProject ||--o{ StudioTask : has
  StudioProject ||--o{ StudioScheduleEvent : has
  StudioProject ||--o{ StudioMedia : has
  StudioProject ||--o{ StudioGallery : has
  StudioGallery ||--o{ StudioGalleryMedia : contains
  StudioClient ||--o{ StudioInvoice : billed
  StudioInvoice ||--o{ StudioInvoiceLineItem : lines
  StudioInvoice ||--o{ StudioPayment : pays
  StudioLead }o--o| StudioClient : converts
  StudioLead }o--o| Lead : links
  StudioProject ||--o{ DeliveryPackage : delivers
  PlatformUser ||--o{ PlatformMembership : member_of
  PlatformTenant ||--o{ PlatformMembership : has
  Client ||--o{ Project : legacy
  Project ||--o{ Gallery : legacy
```

## Proposed consolidation model (docs only — not implemented)

```mermaid
erDiagram
  Party ||--o{ Engagement : books
  Engagement ||--o{ WorkOrder : splits
  WorkOrder ||--o{ Asset : produces
  WorkOrder ||--o{ ReviewGallery : shares
  ReviewGallery ||--o{ ApprovalEvent : records
  Engagement ||--o{ Invoice : bills
  Invoice ||--o{ Payment : settles
  Party ||--o{ IdentityAccount : authenticates
```

**Intent:** map Party←StudioClient, Engagement←StudioProject, Asset←StudioMedia/R2, ReviewGallery←StudioGallery, keep Platform* for future multi-tenant without forcing Day 2 rewrite.

## Issues

- Duplicate customer/project/gallery graphs.
- Missing enforced FKs between Airtable and Neon (external).
- Seed/mock datasets: not exhaustively inventoried Day 1 [Assumption].
- Indexes: not fully audited beyond schema presence [Blocked deep EXPLAIN].
