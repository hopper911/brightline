# Architectural decision register — Studio OS

| ID | Decision | Context | Alternatives | Reasoning | Trade-offs | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ADR-M1 | Modular monolith in existing Next.js app | Shared operators, auth, DB | Microservices; separate app | Speed, shared transactions, reuse | Coupling to site deploy | Days 2–3 architecture | Implemented |
| ADR-M2 | Reuse Prisma/PostgreSQL | Existing Neon | New DB product | Consistency, FKs, migrate history | Shared prod risk → isolate via studio-os-dev | Day 5 guards | Implemented |
| ADR-CRM | StudioLead authoritative CRM | Fragmented leads | External CRM only | Single write path from inquiry | Migration of legacy leads partial | Day 3–4 | Implemented |
| ADR-TX | Transactional convert | Partial creates risk | Multi-step without TX | Atomic client/project/tasks | Longer TX | `convert.ts` + tests | Implemented |
| ADR-HASH | Project-scoped content checksum | Duplicate uploads | Filename-only | Idempotent ingest | Same file two projects allowed | Day 6 | Implemented |
| ADR-LOCAL | Local Sharp processing | Serverless limits | Always R2 through Vercel | CPU/time, Hobby transfer budget | Hosted assets need bucket | Day 6–12 | Local verified |
| ADR-STORE | Storage abstraction | Future cloud | Hardcode FS | Swap backend later | Cloud not wired | assets/storage | Abstraction I; cloud P |
| ADR-011 | StudioNotification activity | New activity table | Dual stores | Avoid schema sprawl | Title fingerprint weak alone | Days 3–11 | Implemented; Day 11 durable keys preferred |
| ADR-AI | Human-controlled AI | Auto-qualify risk | Fully autonomous | Trust + liability | Extra operator step | Day 8 | Mock verified |
| ADR-OUT | Postgres outbox + runs | In-memory queue | External broker | Fits stack; durable | Polling worker needed | Day 9 | Implemented |
| ADR-WH | Durable webhook replay | In-memory Set | Redis-only | Multi-worker safe | Retention policy ops | Day 11 | Implemented |
| ADR-IDEM | StudioIntegrationDelivery | Process Sets | Provider-only idempotency | Survives restart | External exactly-once impossible | Day 11 | Implemented |
| ADR-BI | Governed studio analytics | Mix with traffic analytics | One mega dashboard | Metric clarity | Separate UX | Day 10 | Implemented |
| ADR-TEST | TEST invoice separation | Demo pollution | Shared totals | Financial honesty | Note-based detection | Day 7–11 | Implemented |
| ADR-DB | Independent dev Neon | Shared prod DB | Feature flags only | Fail closed | Extra project cost | Day 5+ | Implemented |
| ADR-STG | Protected staging before prod | Direct prod | — | Risk control | Not yet deployed | Day 12 plan | Proposed |

*Alternatives marked only where discovery/architecture docs or explicit Day N reports support them; others noted as retrospective where helpful.*
