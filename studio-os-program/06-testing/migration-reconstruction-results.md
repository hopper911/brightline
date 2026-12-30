# Migration reconstruction results — Day 12

## Verified on studio-os-dev (not reset)

Studio OS migrations present and previously applied:

- `20261216180000_studio_os_day03_foundation`
- `20261216230000_studio_os_day05_prehardening_idempotency`
- `20261216240000_studio_os_day06_assets`
- `20261216250000_studio_os_day07_collaboration`
- `20261216260000_studio_os_day08_ai`
- `20261216270000_studio_os_day09_automation`
- `20261216280000_studio_os_day11_reliability`

## Empty-database reconstruction

**NOT EXECUTED.**

Reasons:

1. Existing studio-os-dev must not be reset (policy).  
2. No separately authorized empty Neon branch / local Postgres was provisioned.  
3. Host FS deadlock prevented reliable copy of some historical non–Studio OS migration SQL files into the clean workspace.

## Limitation for release

Staging/production migrate-from-zero is **NOT VERIFIED**. Operators must use an approved empty database and `prisma migrate deploy` with Prisma 5.22 before claiming migration reproducibility.
