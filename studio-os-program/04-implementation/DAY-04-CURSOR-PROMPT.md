# DAY-04 CURSOR EXECUTION PROMPT — CRM & Lead Management

**Project:** FDE-SO-001  
**Depends on:** Day 3 foundation on branch `feature/studio-os-day-03-foundation`

---

Implement Day 4 CRM: website inquiry → validated server request → `StudioLead` → qualification status → activity history.

## Hard constraints

- Continue on `feature/studio-os-day-03-foundation` (or merge-forward branch).  
- Reuse `lib/modules/crm` + Zod contracts; do not dual-write Airtable.  
- Preserve CSRF/Turnstile on contact; do not weaken `lib/truth`.  
- No production migrate/deploy unless explicitly ordered.  
- No live AI qualification (defer to AI day) unless wiring existing generate-copy elsewhere.  
- Synthetic data only in tests.  
- Do not auto-commit/push.

## Inventory to reuse

- `app/api/contact` + Turnstile  
- `StudioLead` / `LeadStatus`  
- `CrmService.createLead`  
- Admin leads UI if present  

## Implement

1. Wire contact (or admin) path through `CrmService.createLead` where safe.  
2. `qualifyLead` / status transition using `assertLeadTransition`.  
3. Minimal activity/history (audit helper or stage note).  
4. Authz: staff only for qualify.  
5. Vitest for qualify transitions + contact validation.  
6. Update `studio-os-program` Day 4 status docs.

## Acceptance

- Inquiry creates `StudioLead` NEW (preview/local).  
- Illegal status transitions rejected.  
- No Airtable writes.  
- Tests green for new CRM logic.

## Out of scope

Full onboarding UI, projects orchestration beyond lead link, Stripe, n8n, asset pipeline.
