# SO-001 — CRM verification procedure (Day 4)

**Scenario:** Example Architecture LLC / Alex Morgan / architecture photography / USD 2,500 / 25 edited photographs  
**Data class:** Synthetic only  
**External email:** Do not send (leave Resend unset or use sink)

## Automated evidence (executed)

1. `createLeadFromPublicInquiry` unit test with SO-001-shaped payload — **PASS**  
2. Idempotent duplicate key — **PASS**  
3. `NEW → REVIEWED` + illegal `WON → NEW` — **PASS**  
4. Contact schema validation — **PASS**  
5. Client authz cannot write leads — **PASS**

## Manual procedure (when isolated DB + local app available)

1. Start app against **non-production** `DATABASE_URL`.  
2. Open `/contact`.  
3. Submit:
   - Name: Alex Morgan  
   - Email: alex@example.com  
   - Company: Example Architecture LLC  
   - Type: Architecture photography  
   - Message: Commercial architecture photography — 25 edited photographs, USD 2,500  
4. Confirm UI success **only if** network returns 200.  
5. Admin → `/admin/studio-leads` — locate Alex Morgan.  
6. Open detail — verify fields.  
7. Add qualification note; Mark contacted (`REVIEWED`).  
8. Set follow-up date; Mark qualified.  
9. Refresh — confirm persistence + activity timeline.  
10. Resubmit contact with **same** Idempotency-Key (DevTools) — expect `created: false`, no second lead.  
11. Unauthenticated `GET /api/admin/studio-leads` → 401.  
12. Confirm lead status `QUALIFIED` ready for Day 5 convert.

## Status (updated Day 5 pre-hardening)

| Step class | Status |
| --- | --- |
| Automated CRM logic | **PASS** (47 vitest suite includes convert + idempotency conflict) |
| Live browser E2E | **BLOCKED** |
| Blocker detail | Local `.env` maps to Neon branch **`production`**. `.env.local` maps to archived **`vercel-dev`**. No active isolated writable database for migrate/apply or live inquiry writes. |

### Corrective action

1. Authorize Neon branch create (e.g. `studio-os-day05-dev`) or safe reactivation of `vercel-dev`.  
2. Point local env at that branch only.  
3. Apply Day 3 + Day 5 prehardening migrations.  
4. Re-run this manual procedure.

Do not mark live E2E as passed without running the manual procedure against a verified non-production database.
