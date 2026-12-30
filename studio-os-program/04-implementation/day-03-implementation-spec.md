# Day 3 implementation specification

**Status:** Specification only — do not execute until owner approval and separate Cursor prompt run.

## Target repositories

- `/Users/kiril/Desktop/brightline/brightline` (app + prisma)  
- Docs already in `studio-os-program`  

## Preserve

- All existing Prisma models (no drops)  
- `lib/truth/*`, `proxy.ts` CSRF/MIME/SSRF  
- Public chrome / brand locks  
- Google Sheet formula safety  
- Admin HMAC + client tokens (auth bridge)

## Required schema changes (when approved)

Additive only from `03-architecture/proposed-schema.prisma.txt`:

1. `DomainOutbox` + `OutboxStatus`  
2. `StudioMediaDerivative` + enum  
3. `StudioApproval` + enums  

**Prerequisite:** BL-P0-001 migrate gate; preview/neon branch first; **no prod migrate on Day 3 unless explicitly ordered**.

## Proposed module structure (Day 3)

Create façades (empty or thin wrappers):

- `lib/modules/crm/` → wrap lead creation toward StudioLead  
- `lib/modules/projects/` → wrap status transition guards  
- `lib/shared/contracts/` → Zod schemas for CreateLead / ProjectTransition  

Do **not** move `app/` trees.

## Business services (minimum)

- `CrmService.createLead` (or function export)  
- `ProjectService.assertTransition(from, to)`  

## Data access boundaries

- Prisma calls only inside module repos  
- No Airtable writes from Day 3 code  

## Migration prerequisites

- Owner sign-off SoT/gallery/standalone  
- Backup/PITR awareness checklist  
- Dry-run migrate on preview  

## Tests

- Unit: legal/illegal project transitions  
- Unit: Zod CreateLead  
- Truth tests still pass (allow longer timeout for domain scan if needed)  
- No Playwright required Day 3  

## Security

- No weakening truth rules  
- No new public unauthenticated write surfaces  

## Implementation sequence

1. Confirm sign-offs  
2. Land migrate gate workflow change (or document blocker)  
3. Additive schema on preview  
4. Façades + tests  
5. Stop — no feature UI expansion required Day 3  

## Acceptance criteria

- Preview DB has additive tables  
- Façade unit tests green  
- Production schema unchanged unless approved  
- Git diff limited to intended files  

## Rollback

- Revert app commit  
- Drop additive tables on preview  
- Prod untouched  

## Human approvals required

1. Neon SoT  
2. StudioGallery canonical  
3. Freeze standalone  
4. Any production migration  
