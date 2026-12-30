# DAY-03 CURSOR EXECUTION PROMPT — Studio OS Foundation

**Project:** FDE-SO-001  
**Do not run this prompt until:** owner signed SoT/gallery/standalone + migrate gate plan acknowledged.

---

You are implementing Day 3 of Studio OS for Bright Line Photography.

## Hard constraints

- Work only in `/Users/kiril/Desktop/brightline/brightline` (and update `studio-os-program` status docs if needed).  
- **Do not** drop legacy Prisma models.  
- **Do not** weaken `lib/truth` security.  
- **Do not** clobber Google Sheet formulas.  
- **Do not** install new dependencies unless unavoidable.  
- **Do not** deploy to production.  
- **Do not** run `prisma migrate deploy` against production. Preview/local only.  
- **Do not** start Day 4 CRM UI work beyond façades needed for tests.  
- Prefer additive schema from `studio-os-program/03-architecture/proposed-schema.prisma.txt`.  
- Read ADRs 001–010 and `day-03-implementation-spec.md` first.

## Tasks

1. Verify owner sign-offs recorded; if missing, **stop** and report.  
2. Implement or prepare PR for migrate-on-main gate (BL-P0-001) without applying prod migrate.  
3. Add additive Prisma models (Outbox, MediaDerivative, Approval) and create migration for **non-prod**.  
4. Add `lib/modules/crm` and `lib/modules/projects` façades with Zod contracts and transition guards.  
5. Add Vitest unit tests for transitions + Zod.  
6. Run `npm run typecheck` and focused vitest; record results in `studio-os-program/06-testing/`.  
7. Update `studio-os-program/PROJECT_STATUS.md` for Day 3.  
8. Do **not** commit unless the user explicitly asks.

## Acceptance

Match `day-03-implementation-spec.md` acceptance criteria.

## Out of scope

Airtable sync, standalone UI, Stripe live, n8n changes, public redesign, deleting Gallery/Client legacy tables.
