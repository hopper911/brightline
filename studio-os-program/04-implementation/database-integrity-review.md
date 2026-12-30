# Database integrity review — Day 11

**Target verified:** Neon `brightline-studio-os-dev` / `ep-snowy-smoke-awnivpd8`  
**Production:** `ep-icy-field-ahhobt3q` — untouched

## Migration chain (Studio OS)

| Migration | Purpose |
| --- | --- |
| `20261216180000_studio_os_day03_foundation` | CRM / foundation |
| `20261216230000_studio_os_day05_prehardening_idempotency` | Idempotency |
| `20261216240000_studio_os_day06_assets` | Media + derivatives (+ legacyLeadId reconciliation history) |
| `20261216250000_studio_os_day07_collaboration` | Galleries / delivery / invoices |
| `20261216260000_studio_os_day08_ai` | AI executions |
| `20261216270000_studio_os_day09_automation` | Outbox + automation runs |
| `20261216280000_studio_os_day11_reliability` | WebhookReplay + IntegrationDelivery |

Applied to studio-os-dev via SQL + `_prisma_migrations` insert (Prisma migrate deploy avoided due to local FS deadlock risk). Client regenerated with locked **Prisma 5.22.0**.

## Integrity checks

| Area | Status |
| --- | --- |
| FKs lead→client/project conversion | Present (Days 3–4) |
| Asset↔project / derivatives unique `(mediaId,kind)` | Present |
| Gallery approval revision gates | Service-enforced + tests |
| Invoice Decimal(10,2) | Present |
| Outbox + run uniqueness | Present |
| Webhook replay uniqueness | Day 11 |
| Delivery idempotency uniqueness | Day 11 |
| Queue (Day 11 snapshot) | Outbox 108 PROCESSED / 0 PENDING; Runs 88 SUCCEEDED |

## Reproducibility limitation

Empty-database reconstruction from migrations **not** executed (dev DB not reset). Recommend authorized empty Neon branch migrate on Day 12.

## Prisma reproducibility procedure

1. Confirm `DATABASE_URL` host contains `ep-snowy-smoke-awnivpd8` and not production.  
2. Use `prisma@5.22.0` matching lockfile (isolated `/tmp` install if local CLI deadlocks).  
3. `prisma generate --schema=./prisma/schema.prisma`  
4. Verify delegates: `studioWebhookReplay`, `studioIntegrationDelivery`.
