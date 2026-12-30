# DAY-05 DATABASE ISOLATION & EXECUTION REPORT

**Date:** 2026-12-16  
**Project:** FDE-SO-001  
**Production modified:** No  
**Commits/pushes/deploys:** None

---

## Executive summary

A permanent isolated Studio OS development database was established using **Option B** (independent empty Neon project). Option A (schema-only branch inside `brightline`) failed due to legacy roles without stored passwords. Production was not written to for migrations. Day 3 and Day 5 additive migrations were applied only to the development database. Unit tests **47/47** passed. Genuine DB integration checks for SO-001 (synthetic) passed, including unique idempotency enforcement.

Day 5 client onboarding/orchestration may proceed against this environment.

---

## 1. Option A — Schema-only branch (attempted)

| Item | Result |
| --- | --- |
| Neon docs / CLI support | Confirmed (`neon branches create --schema-only`) |
| Command | `neonctl branches create --name studio-os-dev --parent production --schema-only --project-id sparkling-shadow-45459849` |
| Result | **FAILED** |
| Error | `project with a legacy web access role do not support schema-only branches; role:"anonymous"` |
| Related roles without stored passwords | `anonymous`, `authenticator`, `authenticated` |
| Production password reset | **Not performed** (would alter production Auth roles) |

---

## 2. Option B — Clean development database (executed)

| Item | Value |
| --- | --- |
| Strategy | New empty Neon project + public schema-only dump from production (structure only) + accurate `_prisma_migrations` history + Day 3/5 SQL apply |
| Neon project | `brightline-studio-os-dev` (`falling-bread-95454694`) |
| Branch | `studio-os-dev` (`br-super-dust-awhn2rp5`) |
| Endpoint id | `ep-snowy-smoke-awnivpd8` |
| Region | `aws-us-east-1` |
| Plan impact | Free-tier project (no paid upgrade) |
| Customer data | **None** — StudioLead/StudioClient counts were 0 after schema load |

### Isolation verification

- Production endpoint `ep-icy-field-ahhobt3q` was never targeted by migrate/apply.
- Schema dump used `pg_dump --schema-only --schema=public` (no COPY/INSERT).
- Only `_prisma_migrations` data was copied from production (migration bookkeeping, not CRM customer rows).

---

## 3. Local configuration

| File | Purpose |
| --- | --- |
| `.env.development.local` | Dev `DATABASE_URL` / `DIRECT_URL` + `STUDIO_OS_DEV_ENDPOINT_ID` (gitignored) |
| `.env` | Production URL preserved (untouched for writes) |
| `scripts/assert-db-target-safe.mjs` | Blocks prod endpoint; `--require-dev-marker` |
| `scripts/prisma-with-dev-env.mjs` | Loads `.env.development.local` and runs guard before Prisma |

npm scripts:

- `db:guard`
- `db:migrate:dev` (guarded)
- `test:studio-os`

**Note:** A connection string was briefly printed by `neonctl` during provisioning; the `neondb_owner` password was rotated afterward and `.env.development.local` rewritten.

---

## 4. Migrations applied (development only)

| Migration | Status on studio-os-dev |
| --- | --- |
| Production-equivalent history (69 rows) | Restored into `_prisma_migrations` |
| `20261216180000_studio_os_day03_foundation` | **Applied + recorded** |
| `20261216230000_studio_os_day05_prehardening_idempotency` | **Applied + recorded** |

### Integrity checks

| Check | Result |
| --- | --- |
| `DomainOutbox` table | Present |
| `StudioMediaDerivative` / `StudioApproval` | Present |
| `StudioLead.idempotencyKey` column | Present |
| Unique index `StudioLead_idempotencyKey_key` | Present |
| `_prisma_migrations` total | 71 |

Prisma CLI `migrate deploy` could not be used directly due to local filesystem deadlock reading `node_modules/prisma`; SQL was applied with PostgreSQL 17 `psql` and checksums recorded to match Prisma history expectations.

---

## 5. Test results

### Unit / mocked (Vitest)

| Suite | Result |
| --- | --- |
| `lib/modules` + `lib/shared` + `lib/contact` + `lib/truth` | **47 passed / 0 failed** |

### Database integration (studio-os-dev)

| Check | Result |
| --- | --- |
| Unique idempotency index present | PASS |
| SO-001 synthetic lead create | PASS |
| Duplicate idempotency key rejected by DB | PASS |
| Same email + new key allowed | PASS |
| Qualify + activity notification | PASS |
| Convert to client/project + lead WON | PASS |
| Browser E2E against running Next app | **Not executed** (app server not required for DB gate) |

---

## 6. Safety confirmation

| Requirement | Honored |
| --- | --- |
| No production DB writes (migrations) | Yes |
| No production customer data in development | Yes |
| No automatic truncate of production-derived branch | Yes (Option A abandoned; Option B empty project) |
| No Vercel production env changes | Yes |
| No commit/push/deploy | Yes |
| No paid plan upgrade | Yes |
| Synthetic test data only | Yes |

---

## 7. Day 5 orchestration readiness

**COMPLETE** — see `DAY-05-IMPLEMENTATION-REPORT.md`. Day 6 prompt: `DAY-06-CURSOR-PROMPT.md`.

---

## 8. Corrective notes / limitations

1. Schema-only branching inside project `brightline` remains unavailable until legacy roles get Neon-stored passwords (do not reset on production without a dedicated Auth review).
2. Local Prisma CLI remains fragile under FS deadlock; prefer guarded `psql`/copied CLI (`/tmp` npm pack) for migrate/generate until resolved.
3. Development lives in a **separate Neon project** named `brightline-studio-os-dev`, branch `studio-os-dev` (permanent for Days 5–14).
4. Post-generate schema alignment on devops only: added missing `StudioLead.legacyLeadId` (column was in Prisma schema, absent from Option B dump).
