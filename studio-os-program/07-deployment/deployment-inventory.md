# Deployment inventory

| Item | Detail | Class |
| --- | --- | --- |
| Production URL | https://brightlinephotography.com | Fact |
| Vercel project | `brightline` (`prj_0enO0mw7g3Sec9vniRQ0POVajPQU`) | Fact |
| Root build | workspace → `brightline/.next` | Fact (`/Users/kiril/Desktop/brightline/vercel.json`) |
| App vercel.json | redirects + crons | Fact |
| GitHub Actions CI | lint, typecheck, vitest, e2e ephemeral DB, build | Fact |
| GitHub Actions Deploy | main → migrate deploy + build | Fact — risk |
| Manual migrate | `prod-migrate.yml` | Fact |
| npm deploy scripts | `deploy:prod*` gated by env flags | Fact |
| Hobby constraints | Fast Origin Transfer 10GB etc. | Fact (project rule) |
| Secondary Vercel | `studio-os` (standalone) | Fact light inventory |
| Neon | env-configured; live console [Blocked] | |
| R2 | dual vaults env | Fact |
| Local ops | tools watcher LaunchAgent [Assumption] | |

## Recovery capabilities (documented, not live-tested)

- Neon recovery docs under `brightline/docs/operations` [Fact paths exist from prior audit]
- Day 1 did not execute restore drills [Blocked]
