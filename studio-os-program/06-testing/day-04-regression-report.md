# Day 4 regression report

## Baseline comparison (Day 3)

| Check | Day 3 | Day 4 | Classification |
| --- | --- | --- | --- |
| Vitest foundation modules | 24/24 | 42/42 (expanded) | Improved coverage |
| `lib/truth` | green | green | No regression |
| Lifecycle maps | green | green | No regression |
| Authz roles | green | green | No regression |
| Production migrate | gated | gated | Preserved |
| Contact → Inquiry only | prior behavior | now StudioLead-first | Intentional change |

## Newly introduced regressions

None observed in executed automated suite.

## Environment limitations

- `tsc` / full Next build not re-run in this session (prior Day 3 env FS/timeout risks)  
- Prisma Day 3 migration still unapplied — CRM uses existing `StudioLead` / `StudioNotification` models already in schema  

## Safe to proceed

Day 5 onboarding work can proceed on the same branch once Day 4 docs are accepted. Do not apply migrations to production.
