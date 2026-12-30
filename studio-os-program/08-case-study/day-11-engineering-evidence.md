# Day 11 engineering evidence — MiroTech FDE

| Finding | Business risk | Root cause | Evidence | Remediation | Verification | Limitation | Competency | Service |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| In-memory webhook replay | Duplicate automation side effects | Process-local Set | Day 9 adapters | `StudioWebhookReplay` unique | Day 11 DB tests | Inbound route still must call helper | Integration reliability | Integration reliability engineering |
| In-memory email/webhook dedupe | Multi-worker duplicates | Process memory | Adapter Sets | `StudioIntegrationDelivery` | Concurrent claim test | External exactly-once impossible | Reliability | Software reliability engineering |
| Silent finance truncation | Misstated revenue | 5k scan | finance-metrics | completeness metadata | Unit truncation test | Note-based TEST class | Data integrity | Production readiness assessment |
| Dashboard TEST bleed | Demo invoices as revenue | Missing isTest filter | dashboard-metrics | Exclude TEST | Code + prior synthetic tests | Legacy rows null isTest | Financial controls | Technical debt remediation |
| Browser E2E blocked | Unverified UX | No auth storage-state | Playwright config | Documented unlock; gitignore | Checklist blocked | Needs human login once | QA automation | Automated quality assurance |
| Cloud storage shared risk | Prod data write risk | Shared R2 creds | Env review | Keep local; request bucket | Blocked | Awaiting auth | Env isolation | DevOps / release engineering |

Not a compliance audit or penetration test.
