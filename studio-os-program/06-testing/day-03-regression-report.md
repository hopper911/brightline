# Day 3 regression report

| Issue | Classification | Notes |
| --- | --- | --- |
| Prisma CLI FS deadlock | Environment limitation | Pre-existing machine/FS issue during session |
| Node 22 vs engines 24.x | Pre-existing | Unchanged |
| Domain-lock test timeout (Day 1) | Pre-existing | Not re-run as blocker |
| New foundation unit tests | Pass | No new failures |
| Public/admin/client routes | Not exercised E2E | No App Router edits — risk low |
| deploy.yml migrate removal | Intentional change | Not a regression — security/reliability fix |

**Newly introduced regressions:** none observed in Day 3 unit suite.
