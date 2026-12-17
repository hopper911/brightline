# Business requirements — Studio OS

## Documented facts (from repo / program)

1. Consolidate photography-related technology into one cohesive business OS for Bright Line.
2. Support pillars: architecture/real estate, campaign/advertising, corporate/executive.
3. Preserve production marketing site chrome, brand, and security baselines (`lib/truth/*`).
4. Media ingest (Lightroom → R2) and Studio publishing (Airtable/n8n → Neon) are **parallel tracks** that join via R2 attachment — [Fact] `docs/studio-os/full-system-diagram.md`.
5. Google Sheet formulas on Brightline Image Uploads must never be clobbered — [Fact] project rules.
6. Exclude unrelated MiroTech product applications from this engagement.

## Inferred requirements (assumptions — validate with owner)

1. Single authoritative client and project record across CRM, production, and finance.
2. End-to-end flagship path: inquiry → qualify → onboard → project → ingest → gallery → approve → deliver → invoice → report.
3. Human oversight required for AI-generated copy, pricing, and client communications.
4. Accountant access must remain least-privilege vs owner/admin.
5. Standalone Desktop Studio OS UI should either be retired or clearly positioned as non-production after consolidation.

## Non-goals (Day 1–14 deferred)

- Subscription multi-tenant SaaS billing for other photographers.
- Public site visual redesign / nav renames.
- Replacing R2 with another object store.
- Migrating off Vercel/Neon without explicit request.

## Functional requirement themes

| ID | Theme | Priority hint |
| --- | --- | --- |
| BR-01 | Unified CRM / lead lifecycle | P1 |
| BR-02 | Project orchestration with clear status machine | P1 |
| BR-03 | Reliable media ingest to R2 with auditability | P0/P1 |
| BR-04 | Client gallery + approval + delivery | P1 |
| BR-05 | Invoicing + payment reconciliation | P1 |
| BR-06 | AI assist with human approval gates | P2 |
| BR-07 | Automation adapters (n8n/Airtable/Sheet) without dual SoT drift | P1 |
| BR-08 | Security, CSRF, upload MIME, isolation | P0 |
