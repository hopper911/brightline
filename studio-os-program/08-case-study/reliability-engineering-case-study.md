# Reliability engineering case study — Studio OS Day 11

## Context

Bright Line Photography’s Studio OS shares a Next.js monolith with the marketing site. After Days 3–10 delivered CRM through analytics on an isolated Neon development database, Day 11 froze features and hardened durability, authorization clarity, financial honesty, and operability.

## Approach

1. **Fail closed on environment** — DB guards refuse production endpoint IDs.  
2. **Persist idempotency** — uniqueness constraints for webhook events and outbound deliveries.  
3. **Make incompleteness visible** — financial scans declare truncation.  
4. **Separate liveness from optional integrations** — health checks.  
5. **Document blocked paths honestly** — browser E2E and cloud storage.

## Results

- Unit tests 108 → 114; DB 18 → 22 (skips documented).  
- Outbox backlog cleared (108 PROCESSED / 0 PENDING at verification).  
- Production unchanged; no commits executed.

## Transferable value

MiroTech offerings: application security hardening, software reliability engineering, database migration engineering, production readiness assessment, integration reliability, operational monitoring, access control, automated QA, DevOps/release engineering, DR planning.
