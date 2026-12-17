# SO-001 — Collaboration verification (Day 7)

## Automated service/DB path

Executed via `lib/modules/galleries/day07.db.integration.test.ts` on studio-os-dev:

1. Synthetic lead → QUALIFIED → convert  
2. Ingest **3** READY assets (commercial brief remains 25)  
3. Create + publish StudioGallery (access code)  
4. Client selections submit → PENDING approval (idempotent)  
5. Admin APPROVED → FINALIZED  
6. Delivery package READY → PUBLISHED; local key resolve  
7. Project gates: CLIENT_REVIEWING → FINAL_APPROVED → DELIVERED  
8. Draft invoice + TEST PDF (local) + issue TEST  

## Browser

**Blocked** in this session (no admin cookie / `next dev` session). Admin UI exists at `/admin/projects/[id]/collaboration`; client at `/client/studio/[accessCode]`.
