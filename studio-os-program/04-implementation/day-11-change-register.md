# Day 11 change register

| Change | Path | Risk | Rollback |
| --- | --- | --- | --- |
| Add replay + delivery tables | migration `20261216280000_*` | Low (additive) | Drop tables on dev only if needed |
| Durable delivery helpers | `adapters/durable-delivery.ts` | Low | Revert adapters to memory (not recommended) |
| Adapter/registry wiring | email/webhook/registry | Med | Keep memory fallback when `db` absent |
| Finance completeness | `finance-metrics.ts` | Low | N/A additive metadata |
| Dashboard TEST exclusion | `dashboard-metrics.ts` | Low | Revert filter |
| Health routes | `app/api/studio-os/health`, admin health | Low | Remove routes |
| Authz matrix expansion | `lib/shared/authz/roles.ts` | Med | Keep prior API; new actions additive |
| Reliability tests | day11 `*.test.ts` | Low | Delete tests |
| Gitignore auth state | `.gitignore` | Low | N/A |
| Docs | `studio-os-program/**` Day 11 set | None | N/A |

No production writes. No commits.
