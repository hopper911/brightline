# Foundation change register — Day 3

| ID | File | Action | Purpose |
| --- | --- | --- | --- |
| C01 | `.github/workflows/deploy.yml` | Modified | Remove auto migrate on main |
| C02 | `prisma/schema.prisma` | Modified | Additive Day 3 models/enums |
| C03 | `prisma/migrations/20261216180000_studio_os_day03_foundation/migration.sql` | Added | Review-only SQL |
| C04 | `lib/modules/crm/*` | Added | Lead façade + tests + SO-001 fixture |
| C05 | `lib/modules/projects/*` | Added | Transition assert + tests |
| C06 | `lib/shared/contracts/*` | Added | Zod schemas + tests |
| C07 | `lib/shared/errors/*` | Added | AppError + mapping tests |
| C08 | `lib/shared/lifecycle/*` | Added | Transition tables + asserts |
| C09 | `lib/shared/authz/*` | Added | Role matrix helpers |
| C10 | `lib/shared/logging/*` | Added | Structured sanitized logger |
| C11 | `lib/shared/config/*` | Added | Server config loader |
| C12 | `lib/shared/audit/*` | Added | Lightweight audit log helper |

Untracked pre-existing: `AGENTS.md` (preserved, not owned by Day 3).
