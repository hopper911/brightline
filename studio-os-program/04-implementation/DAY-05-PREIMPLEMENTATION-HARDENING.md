# DAY-05 PRE-IMPLEMENTATION HARDENING

**Project:** FDE-SO-001  
**Date:** 2026-12-16  
**Branch:** `feature/studio-os-day-04-crm` (hardening ahead of Day 5 orchestration)  
**Production modified:** No

---

## 1. Original Day 4 limitations addressed

| Limitation | Status after hardening |
| --- | --- |
| Convert API allows non-QUALIFIED leads | **Remediated** — `convertQualifiedLead` requires `QUALIFIED` |
| Convert set lead to QUALIFIED not WON | **Remediated** — successful convert → `WON` + `lead.converted` activity |
| Idempotency via `findFirst` on `inquirySource` | **Code remediated** + **migration generated**; **not applied** (isolation gate) |
| Live Neon / browser SO-001 blocked | **Remediated for DB** — `studio-os-dev` Option B; browser E2E still optional |
| Day 3 migration unapplied | **Applied on studio-os-dev only** (production untouched) |
| Activity via StudioNotification | **Retained** — ADR-011 |

---

## 2. Task 1 — Development environment verification

### Neon project

- Project: `brightline` (`sparkling-shadow-45459849`)
- Org plan: free

### Endpoint mapping (credentials not exposed)

| Local env file | Endpoint id | Neon branch | Classification |
| --- | --- | --- | --- |
| `.env` | `ep-icy-field-ahhobt3q` | `production` (`br-broad-night-ahm7260a`, primary, Vercel production) | **PRODUCTION — do not migrate/write for Day 5 prep** |
| `.env.local` | `ep-late-bird-ah4dqdr5` | `vercel-dev` (`br-still-poetry-ahglz1f0`) | Non-prod candidate but **archived** |

### Day 3 migration review

File: `prisma/migrations/20261216180000_studio_os_day03_foundation/migration.sql`

- Additive only (CREATE TYPE/TABLE/INDEX/FK)
- No DROP / destructive alters
- **Not applied** — isolation not proven for an active writable non-prod branch

### Isolation gate (blocking)

No active isolated development database is available for migrate/apply or live CRM integration.

**Required corrective action (needs explicit user authorization):**

1. Create Neon branch e.g. `studio-os-day05-dev` from `production` (or unarchive/wake `vercel-dev` and confirm it is safe).
2. Point local `DATABASE_URL` / `DIRECT_URL` at that branch only.
3. Apply Day 3 foundation migration, then Day 5 prehardening idempotency migration.
4. Re-run integrity checks (`prisma migrate status`, table presence for `DomainOutbox`, unique index on `StudioLead.idempotencyKey`).

Until then: **no migrate deploy**, **no live SO-001 writes**, **Day 5 DB-dependent orchestration remains gated**.

---

## 3. Task 2 — Lead conversion hardening

### Implementation

- New service: [`brightline/lib/modules/crm/convert.ts`](../../brightline/lib/modules/crm/convert.ts) — `convertQualifiedLead`
- Route: [`brightline/app/api/admin/studio-leads/[id]/convert/route.ts`](../../brightline/app/api/admin/studio-leads/[id]/convert/route.ts) delegates to service
- CSRF + admin auth retained/enforced
- Rules:
  - Staff write authz required
  - Non-QUALIFIED → `INVALID_STATE_TRANSITION`
  - Already converted → idempotent existing ids
  - QUALIFIED → transaction: client + project + lead `WON` + `lead.converted` activity

### Tests

`lib/modules/crm/convert.test.ts` — unauthorized, invalid status, idempotent, happy path.

---

## 4. Task 3 — Concurrency-safe idempotency

### Design

- Dedicated nullable unique column: `StudioLead.idempotencyKey`
- Preserve `inquirySource` for business attribution (`website_contact`, etc.)
- App path: lookup by key → conflict if payload email/name/message differs → on `P2002` race, re-read and return or conflict
- Legacy fallback: still recognizes `inquirySource = idem:{key}` until migration applied

### Database changes (generate-only)

- Schema: `idempotencyKey String? @unique` + index on `inquirySource`
- Migration: `prisma/migrations/20261216230000_studio_os_day05_prehardening_idempotency/migration.sql`
- **Apply status:** NOT EXECUTED (blocked by Task 1 isolation gate)

---

## 5. Task 4 — SO-001 CRM verification

| Check | Result |
| --- | --- |
| Unit/mocked inquiry → StudioLead | **PASS** (automated) |
| Idempotent + conflict payload | **PASS** (automated) |
| Live public inquiry against isolated DB | **BLOCKED** — no active non-prod DB |
| CRM dashboard / browser | **BLOCKED** — same |
| Admin auth 401 | Covered by route pattern; live call not executed |

Procedure remains: `06-testing/SO-001-crm-verification.md`

---

## 6. Task 5 — Activity history decision

**ADR-011:** Retain `StudioNotification` (`kind=lead.activity`) for current sprint.  
No new activity subsystem. Adequate for conversion orchestration once Day 5 proceeds.

---

## 7. Task 6 — Regression / test results

| Class | Executed | Result |
| --- | --- | --- |
| Unit (vitest modules/shared/contact/truth) | **47** | **47 passed / 0 failed** |
| Database integration (live Neon) | 0 | **Blocked** |
| Browser E2E | 0 | **Blocked** |

Baseline comparison: Day 4 reported 42; hardening suite now **47** (+ convert + conflict cases).  
Log: `06-testing/_day05-preharden-vitest.log`

---

## 8. Files modified / created

### Application

- `lib/modules/crm/convert.ts` (new)
- `lib/modules/crm/convert.test.ts` (new)
- `lib/modules/crm/service.ts` (idempotencyKey path)
- `lib/modules/crm/service.test.ts` (updated)
- `lib/modules/crm/activity.ts` (`lead.converted`)
- `lib/modules/crm/index.ts`
- `app/api/admin/studio-leads/[id]/convert/route.ts`
- `prisma/schema.prisma` (`idempotencyKey`)
- `prisma/migrations/20261216230000_studio_os_day05_prehardening_idempotency/migration.sql` (new)

### Documentation

- This file
- `03-architecture/decisions/ADR-011.md`
- `PROJECT_STATUS.md`

---

## 9. Remaining blockers

1. **No active isolated Neon branch** for migrate/apply or live CRM E2E  
2. Day 3 + Day 5 prehardening migrations **unapplied**  
3. Live SO-001 browser verification pending (1)+(2)  
4. Unique index effectiveness deferred until migration applied  

---

## 10. Day 5 implementation readiness

| Dependency | Ready? |
| --- | --- |
| QUALIFIED-only convert (server) | **Yes** |
| Convert → WON + activity | **Yes** |
| Idempotency application logic | **Yes** |
| Idempotency DB unique constraint live | **Yes** — applied on `studio-os-dev` |
| Live CRM persistence proof | **Yes** — synthetic SO-001 on `studio-os-dev` |
| Full Day 5 onboarding/orchestration | **Authorized to resume** |

**Follow-up:** See `DAY-05-DATABASE-ISOLATION-REPORT.md` (Option B empty Neon project `brightline-studio-os-dev`).
