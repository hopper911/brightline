# Workflow test plan — SO-001

## Scenario SO-001 (synthetic)

| Field | Value |
| --- | --- |
| Customer | Example Architecture LLC |
| Project | Commercial architecture photography |
| Value | $2,500 |
| Deliverables | 25 edited images |

### Happy path steps

1. Customer inquiry (contact form / Lead)
2. Lead qualification (StudioLead status)
3. Client creation (StudioClient)
4. Project creation (StudioProject)
5. Asset upload (R2 via admin or watcher — **staging only**)
6. Gallery creation + share token
7. Client approval / selections
8. Delivery package
9. Invoice + Stripe test mode
10. Reporting snapshot

### Safety constraints

- Use synthetic data only.
- Do **not** run against production Stripe live mode, production Sheet, or production R2 bulk.
- Do **not** run `db:migrate`, `deploy:prod*`, or `studio-os:verify` against production without owner approval.
- Prefer Vitest unit tests and typecheck for Day 1 automated evidence.

## Manual verification plan (human)

| Step | Actor | Environment | Pass criteria |
| --- | --- | --- | --- |
| Create draft StudioProject via admin | Owner | Preview or local | Record in Neon |
| Attach 2 sample images from R2 | Owner | Non-prod vault if available | Media linked |
| Create gallery + token | Owner | — | Client URL opens |
| Select images as client | Owner | Incognito | Selections persisted |
| Create invoice $2500 test mode | Owner | Stripe test | Checkout completes |
| Confirm accountant sees payment | Owner | — | Status paid |
| Airtable/n8n create→publish | Owner | Staging secrets | Public draft URL |

## Automated candidates (Day 1)

| Check | Command | Safe? |
| --- | --- | --- |
| Typecheck | `npm run typecheck` in brightline | Yes — no migrate |
| Unit tests | `npm test` | Yes — Vitest mocked DB per docs |
| Lint | `npm run lint` | Yes |
| Playwright e2e | `npm run test:e2e` | **Caution** — needs app+DB; skip if points at prod |
| studio-os:verify | `npm run studio-os:verify` | **Blocked** without knowing target URL/secrets |
| Build | `npm run build` | Mostly safe (prisma generate only) but heavy; optional |
