# Database migration record

## Day 3 — `20261216180000_studio_os_day03_foundation`

| Field | Value |
| --- | --- |
| Path | `brightline/prisma/migrations/20261216180000_studio_os_day03_foundation/migration.sql` |
| Nature | Additive (DomainOutbox, StudioMediaDerivative, StudioApproval, enums) |
| Applied on | **studio-os-dev** (Day 5 isolation) |
| Production | **Not applied** |

## Day 5 — `20261216230000_studio_os_day05_prehardening_idempotency`

| Field | Value |
| --- | --- |
| Path | `…/20261216230000_studio_os_day05_prehardening_idempotency/migration.sql` |
| Nature | `StudioLead.idempotencyKey` nullable unique |
| Applied on | **studio-os-dev** |
| Production | **Not applied** |

## Day 6 — `20261216240000_studio_os_day06_assets`

| Field | Value |
| --- | --- |
| Path | `…/20261216240000_studio_os_day06_assets/migration.sql` |
| Nature | StudioMedia processing fields; nullable keys; checksum unique; reconcile `legacyLeadId` IF NOT EXISTS |
| Checksum | `fca36cdc47e683e4ca8678b46d6d45a239e87ffc7049a066743b8b72da5106e2` |
| Applied on | **studio-os-dev** via guarded `psql` + `_prisma_migrations` insert |
| Production | **Not applied** |

## Day 7 — `20261216250000_studio_os_day07_collaboration`

| Field | Value |
| --- | --- |
| Path | `…/20261216250000_studio_os_day07_collaboration/migration.sql` |
| Nature | StudioGallery revision/client/publish/selection fields; StudioApproval galleryRevision + idempotencyKey; StudioDeliveryPackage(+Item) + StudioDeliveryStatus |
| Checksum | `d2d7bb805a2b923097b829ee40a1d27f258059e63c34aae6f02b24536fddcaf7` |
| Applied on | **studio-os-dev** |
| Production | **Not applied** |

## Day 8 — `20261216260000_studio_os_day08_ai`

| Field | Value |
| --- | --- |
| Path | `…/20261216260000_studio_os_day08_ai/migration.sql` |
| Nature | `StudioAiExecution` + task/status/review enums |
| Checksum | `3e8739ce660947796c8e6cc4104d281bf718b4a99b8f98781c22846605be4b70` |
| Applied on | **studio-os-dev** |
| Production | **Not applied** |

## Day 9 — `20261216270000_studio_os_day09_automation`

| Field | Value |
| --- | --- |
| Path | `…/20261216270000_studio_os_day09_automation/migration.sql` |
| Nature | DomainOutbox `causationId` / `idempotencyKey` / `leaseUntil`; `StudioAutomationRun` + status enum |
| Applied on | **studio-os-dev** via guarded `psql` + `_prisma_migrations` insert (`20261216270000_day09_auto`) |
| Production | **Not applied** |

## Manual drift note

`StudioLead.legacyLeadId` was added manually during Day 5 Option B alignment; Day 6 migration includes `IF NOT EXISTS` so fresh devops DBs reproduce without double-apply failure.
