# Forward Deployed Engineering interview guide — Studio OS

Frame work accurately as an AI-assisted engineering engagement directed and reviewed through MiroTech FDE practice.

| # | Question | Concise answer | Detail / reference | Follow-up | Gap |
| --- | --- | --- | --- | --- | --- |
| 1 | Business problem? | Fragmented creative-ops lifecycle | Day 1 discovery | How validated? | No $ loss metrics |
| 2 | Existing software eval? | Inventory Next/Prisma/admin/client/R2 path | Day 1–2 audits | What kept? | — |
| 3 | Why modular monolith? | Shared TX/auth/deploy; timebox | ADR-M1 | When microservices? | — |
| 4 | CRM ↔ projects? | Lead convert transactional | `crm/convert.ts` | Idempotency? | — |
| 5 | Transactional consistency? | Single DB TX for convert | Day 5 tests | Partial failure? | — |
| 6 | Duplicate submissions? | Inquiry idempotency keys | Day 5 | Multi-tab? | — |
| 7 | Storage vs DB consistency? | DB row then objects; checksums | Day 6 | Orphan objects? | Cloud N |
| 8 | Private client resources? | Session + authz matrix | roles.ts | Browser IDOR? | E2E incomplete |
| 9 | AI safely? | Disabled default; mock; schemas | Day 8 | Prompt injection? | Live N |
| 10 | Why HITL mandatory? | Trust/liability; no auto-qualify | service rules | Override cases? | — |
| 11 | Persist business events? | DomainOutbox | Day 9 | Ordering? | — |
| 12 | Automation retries? | Backoff, lease, dead-letter | engine.ts | Poison messages? | — |
| 13 | Durable webhook replay? | Unique scope+eventId after HMAC | Day 11 | vs business idempotency? | — |
| 14 | Financial governance? | TEST exclude + truncation flag | finance-metrics | isTest column? | Note-based |
| 15 | Protect production? | Endpoint guards; no prod writes | assert-db-target-safe | Hobby transfer? | — |
| 16 | Verification done? | 114/22+5; build; health | Day 12 | Coverage %? | Don’t invent |
| 17 | Before production? | Commit, staging, storage, E2E, migrate rebuild | limitations doc | Timeline? | Auth-dependent |
| 18 | Trade-offs? | Local Sharp; mock AI; monolith | ADR register | Regrets? | Honest |
