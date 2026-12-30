# Proposed Cursor project rules (Day 2 — NOT installed)

Save as future `.cursor/rules/studio-os-architecture.mdc` only after owner approval.

```mdc
---
description: Studio OS modular monolith constraints
globs: brightline/**/*
---
# Studio OS

- Neon Studio* models are operational SoT; do not dual-write Airtable as SoT.
- Prefer lib/modules façades; do not invent microservices or message brokers.
- Client galleries: StudioGallery + DeliveryPackage; do not expand legacy Gallery* unless migrating.
- AI may propose only; human approval before mutating business records; never auto-pay or alter contracts.
- Image processing belongs in tools/ watcher — not long jobs on Vercel routes.
- Preserve lib/truth security (CSRF, MIME, SSRF). Never clobber Google Sheet formulas.
- Migrations only via gated workflow — not every main deploy.
- No real customer data in fixtures; use SO-001 synthetic data.
- Do not revive Desktop studio-os-standalone as production.
```
