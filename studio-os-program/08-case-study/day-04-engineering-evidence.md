# Day 4 engineering evidence — MiroTech FDE

## Capability: Inquiry → CRM persistence

| Dimension | Evidence |
| --- | --- |
| Business problem | Website inquiries did not reliably become operable Studio OS leads |
| Existing limitation | Contact wrote legacy Inquiry; StudioLead admin existed but was disconnected |
| Engineering requirement | Single authoritative lead create before customer success |
| Implementation | `createLeadFromPublicInquiry` + contact service reorder |
| Repo evidence | `lib/modules/crm/service.ts`, `lib/services/contact.ts`, `app/api/contact/route.ts` |
| Verification | Vitest public inquiry + idempotency PASS |
| Outcome metric (method) | Lead creation success rate = successful StudioLead creates / contact 2xx |
| Limitation | Live DB E2E pending isolated env |
| Competency | Systems integration / CRM implementation |
| Commercial service | Website and backend integration |

## Capability: Lead lifecycle & qualification

| Dimension | Evidence |
| --- | --- |
| Business problem | Operators need controlled progression without arbitrary status jumps |
| Implementation | `LEAD_TRANSITIONS` + `updateLeadStatus` + admin UI gates |
| Verification | Transition unit tests PASS |
| Competency | Business process engineering |
| Commercial service | Customer lifecycle management |

## Capability: Operational visibility

| Dimension | Evidence |
| --- | --- |
| Implementation | Summary counts, overdue follow-ups, activity timeline |
| Repo evidence | `studio-leads/page.tsx`, `activity.ts` |
| Competency | Operational workflow engineering |
| Commercial service | Custom business application development |

## Measurement methods (not claimed as live customer KPIs)

1. Inquiry-to-CRM processing time — server timing logs around `createLead`  
2. Manual data entry steps eliminated — contact no longer requires re-keying into Studio leads  
3. Duplicate prevention — idempotent hit rate from logs `createLead.idempotentHit`  
4. Follow-up visibility — `overdueFollowUps` count on CRM dashboard  
