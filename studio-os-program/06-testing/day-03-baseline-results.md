# Day 3 baseline (pre-change / environment)

| Check | Command | Result | Notes |
| --- | --- | --- | --- |
| Branch create | `git checkout -b feature/studio-os-day-03-foundation` | Partial | Initial sandbox deadlock; branch ref created; HEAD switched via file rewrite |
| Prisma validate | `npx prisma validate` | Blocked intermittently | FS deadlock on prisma binary (`Resource deadlock avoided`) |
| DB host class | hostname only from env files | `neon-unknown-branch` | Migrate apply blocked by policy |
| Node / npm | versions | v22.22.0 / 10.9.4 | engines want 24.x (pre-existing) |
| Day 1 known issues | truth domain-lock / tsc timeout | Pre-existing | Not treated as Day 3 regressions |

Working tree before Day 3 edits: `?? AGENTS.md` only.
