# Business overview — Bright Line Photography

**Classification legend:** [Fact] verified in repo/docs · [Assumption] inferred · [Blocked] not verified Day 1

## Entity

| Field | Value | Class |
| --- | --- | --- |
| Legal / brand name | BRIGHTLINE Photography / Bright Line Photography | [Fact] `lib/truth/brand-lock.ts`, brand rules |
| Production site | https://brightlinephotography.com | [Fact] |
| Service area | NJ / NY metro (NYC, Brooklyn, Jersey City, Hoboken, Tri-State) | [Fact] brand lock |
| Primary categories | Architecture & real estate; Campaign & advertising; Corporate & executive | [Fact] program brief + CMS pillars `arc` / `cam` / `cor` |

## Organizational layers (engagement)

1. **MiroTech Solutions** — engineering / consulting provider for Studio OS.
2. **Studio OS** — unified operating system for photographer business operations + publishing automation.
3. **Bright Line Photography** — flagship implementation and production case study.

## Current operating model (documented)

Bright Line runs a **hybrid** stack:

| Layer | Role | Class |
| --- | --- | --- |
| Public marketing site | Lead capture, Work/Galleries/Services positioning | [Fact] App Router public routes |
| Admin Mission Control | Content, media, R2, clients, leads, invoices, delivery | [Fact] `/admin` |
| Studio CMS / ops | Studio projects, tasks, calendar, finance, publishing | [Fact] `/studio` |
| Accountant portal | Invoices, payments, expenses, ledger | [Fact] `/accountant` |
| Client portal | Gallery access, documents, forms | [Fact] `/client` |
| Media ingest track | Lightroom → disk → watcher → Sharp → R2 + Google Sheet | [Fact] `docs/studio-os/full-system-diagram.md` |
| Studio OS publish track | Airtable → n8n → `/api/projects/*` → Neon `StudioProject` | [Fact] `docs/studio-os/overview.md` |
| Desktop Studio OS UI | Separate Next 15 “mission control” copies | [Fact] light inventory; not nested in production git |

## Value proposition for Studio OS consolidation

Reduce fragmented tools (Sheet, Airtable, admin, standalone UI, email, Stripe) into one coherent workflow from inquiry through delivery and invoicing, while preserving the production marketing site and media pipeline.

## What is not claimed

- Baseline revenue, conversion rates, or hours saved — **not measured on Day 1**.
- Live Airtable/n8n production connectivity — **[Blocked]** without operator verification.
