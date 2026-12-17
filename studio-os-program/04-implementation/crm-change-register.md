# CRM change register — Day 4

| ID | Change | Files | Risk |
| --- | --- | --- | --- |
| D4-01 | Extended CrmService (lifecycle, notes, follow-up, summary, public create) | `lib/modules/crm/*` | Low |
| D4-02 | Contact service creates StudioLead first | `lib/services/contact.ts` | Med — inquiry path |
| D4-03 | Contact route idempotency + AppError | `app/api/contact/route.ts` | Low |
| D4-04 | Contact client Idempotency-Key | `app/contact/ContactPageClient.tsx` | Low |
| D4-05 | Admin studio-leads APIs use CrmService | `app/api/admin/studio-leads/**` | Med |
| D4-06 | CRM dashboard counts + overdue filter | `app/admin/.../studio-leads/page.tsx` | Low |
| D4-07 | Lead detail qualification + activity | `lead-detail.tsx`, `[id]/page.tsx` | Low |
| D4-08 | CRM + contact tests | `*.test.ts` | None |

## Not changed

- Production DB  
- Day 3 migration apply  
- `lib/truth/*`  
- Admin sidebar scroll / Lenis locks  
- Airtable dual-write  
