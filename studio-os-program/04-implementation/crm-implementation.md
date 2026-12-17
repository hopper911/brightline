# CRM implementation — Day 4

## Authoritative record

**`StudioLead`** (Neon / Prisma) is the single source of truth for CRM leads.

| Legacy surface | Disposition |
| --- | --- |
| `Inquiry` table via `lib/queries/inquiry` | Best-effort archive after StudioLead succeeds |
| `/admin/leads` (legacy inbound) | Preserved; not authoritative |
| Airtable | Not written |

## Domain service (`lib/modules/crm`)

| Operation | Purpose |
| --- | --- |
| `createLead` | Validated create + idempotency |
| `createLeadFromPublicInquiry` | Website → CRM (automation actor) |
| `getLeadById` / `listLeads` | Admin reads |
| `updateLeadStatus` | Lifecycle-enforced transitions + activity |
| `addLeadNote` | Qualification / internal notes |
| `setFollowUpDate` | Follow-up tracking + activity |
| `getLeadSummaryCounts` | Dashboard counters |
| `recordLeadActivity` / `listLeadActivities` | Audit timeline via `StudioNotification` |

## Required vs optional inquiry fields

**Required:** name, email, message  
**Optional:** company, phone, projectType → `serviceType`, budget → `budgetRange`, location (folded into message), timeline, honeypot `companyWebsite`

## Service categories

Mapped from public `projectType` via `mapProjectTypeToService`:

- `architecture_real_estate`
- `campaign_advertising`
- `corporate_executive`
- `other`

## AI extension point (Day 8)

Qualification UI is human-only. Future AI recommendations must append notes / suggestions without auto-changing `LeadStatus`.
