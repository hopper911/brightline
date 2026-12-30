# Transactional outbox (DomainOutbox)

Reuses Day 3 `DomainOutbox` (ADR-005). Day 9 extensions:

- `causationId`
- `idempotencyKey` (unique)
- `leaseUntil` (claim recovery)
- Relation to `StudioAutomationRun`

## States

`PENDING` → `PROCESSING` → `PROCESSED` | `FAILED` | `DEAD`

## Claim semantics

Workers claim with `updateMany` on PENDING / expired PROCESSING leases / retryable FAILED. At-least-once delivery; handlers must be idempotent.

## Migration

`prisma/migrations/20261216270000_studio_os_day09_automation/` — applied to studio-os-dev only.
