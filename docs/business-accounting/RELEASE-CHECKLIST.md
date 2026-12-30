# Release checklist

Production release requires explicit owner approval. No production migration, deployment, or credential change was performed. Details: `RELEASE-READINESS.md`.

## Completed in development

- [x] Production source identified: CLI deployment of `feat/editorial-os-brightline-links` at `06e9c0e`, an ancestor of the feature branch.
- [x] Dedicated private accounting storage code; photography bucket fallback refused; unit tests pass.
- [x] ClamAV quarantine scanning; EICAR rejected; unscanned files inaccessible; manual release removed.
- [x] Accountant uploads disabled unless scanning is available.
- [x] Clean `npm ci`, TypeScript 0 errors, ESLint 0 errors, Prisma validate, production build.
- [x] Full Vitest suite (see `TEST-RESULTS.md`).
- [x] Accounting integration suites: 48 passed as owner role and as least-privilege runtime role.
- [x] Playwright: 26 passed in Chrome as least-privilege runtime role.
- [x] Public pages and navigation unchanged; anonymous access redirected or refused.
- [x] Accounting migration rehearsed on isolated Neon branch `br-dark-tooth-ahpa8qd6`; existing data preserved.
- [x] Least-privilege runtime role script rehearsed on the Neon branch and locally.

## Required before production

- [ ] Bucket-scoped `ACCOUNTING_R2_*` credentials in Vercel Production and Preview, and locally for the dev bucket.
- [ ] `npx tsx scripts/verify-accounting-r2-dev.ts` passes against `brightline-accounting-private-dev`.
- [ ] Free a Neon branch slot and create a recovery branch from production immediately before migrating.
- [ ] Owner decision: restricted mode (no scanning in production) or an approved external scanning service.
- [ ] Protected preview deployment against isolated database and dev accounting bucket.
- [ ] Owner approval for production migration and deployment.

## Recommended

- [ ] Adopt the runtime role for production `DATABASE_URL` after preview verification.
- [ ] Reconcile `Lead.studioLeadId` drift in a separate change.
- [ ] Align the Vercel Git production branch with the production lineage through a reviewed pull request.

## Feature classification

| Feature | Classification |
| --- | --- |
| Business profiles, brands, formation, registrations | VERIFIED WORKING |
| Dashboard, accounts, transactions, categories, assets | VERIFIED WORKING |
| Historical CSV imports and duplicate detection | VERIFIED WORKING |
| Tax-year workspaces and compliance calendar | VERIFIED WORKING |
| Accountant invitations, TOTP, scope, revocation, requests, packages | VERIFIED WORKING |
| Malware scanning | VERIFIED locally; UNAVAILABLE on Vercel |
| Document vault | RESTRICTED: local storage verified; live private R2 NOT VERIFIED; production uploads stay quarantined |
| Accountant uploads | DISABLED |
| Least-privilege database role | VERIFIED on rehearsal; NOT APPLIED to production |
| Production migration and deployment | BLOCKED |
| Bank and processor integrations, notifications, tax calculations, filings | DEFERRED |

## Recommendation

**NO-GO for production release.**
