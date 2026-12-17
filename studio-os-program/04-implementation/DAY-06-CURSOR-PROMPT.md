# DAY-06 CURSOR EXECUTION PROMPT — Asset Pipeline Foundations

**Project:** FDE-SO-001  
**Depends on:** Day 5 onboarding complete (see `DAY-05-IMPLEMENTATION-REPORT.md`)  
**Do not execute until Day 5 is accepted.**

---

## Objective

Establish durable Studio OS asset ingest foundations for converted projects: register media against `StudioProject`, preserve R2-safe upload paths, and prepare derivative / approval hooks without production DAM bulk work.

## Hard constraints

- Target **`studio-os-dev` only** (`ep-snowy-smoke-awnivpd8`). Use `npm run db:guard` / `db:migrate:dev`.  
- No production R2 bulk transfers through Vercel (Hobby Fast Origin Transfer). Prefer local/direct R2 when needed.  
- No production migrate / deploy / commit unless explicitly ordered.  
- Preserve CSRF, upload MIME allowlist, SSRF guards, `lib/truth`.  
- Synthetic fixtures only.  
- Do not begin Day 7 finance automation.

## Inventory to reuse

| Asset | Location |
| --- | --- |
| Converted projects | Day 5 `StudioProject` + tasks |
| Media models | `StudioMediaDerivative`, related Prisma models |
| Upload MIME allowlist | `lib/truth/security` / upload helpers |
| R2 clients | Existing admin R2 utilities (local credentials) |
| Approvals | `StudioApproval` (Day 3 foundation) |

## Implement

1. Map converted project → asset registry entry points (admin API + service module).  
2. Enforce MIME allowlist; reject SVG/HTML.  
3. Idempotent ingest keys / content hashes where models support them.  
4. Wire minimal operator visibility on project detail (counts / status only).  
5. Vitest + guarded DB integration on `studio-os-dev`.  
6. Docs under `04-implementation/` + Day 7 prompt stub.

## Acceptance

- Synthetic asset can be registered to a Day 5 converted project on `studio-os-dev`.  
- Illegal MIME rejected.  
- Re-ingest idempotent.  
- Production untouched.

## Out of scope

Full public DAM UI redesign, Stripe, n8n, AI captioning at scale, MiroTech R2 reorg.
