# Test results

All commands ran in `/Users/kiril/Projects/worktrees/brightline-business-accounting` on branch `feat/business-accounting-center`, against the local database `brightline_business_accounting_dev`. Results are from December 22, 2026.

## Baseline at `06e9c0e`

| Check | Baseline |
| --- | --- |
| `npx tsc --noEmit` | 21 errors |
| `npm run lint` | 1 error, 95 warnings |
| `lib/r2-browser-prefixes.test.ts` | 2 failing tests |
| `npm ci` | Failed because `package-lock.json` did not match `package.json` |

## Validation after hardening

| Command | Result |
| --- | --- |
| `npx prisma validate` | Passed |
| `npx tsc --noEmit` | Passed, 0 errors |
| `npm run lint` | Passed, 0 errors, 93 warnings in unrelated files |
| ESLint on accounting, accountant, receipt, and browser test files | Passed |
| `npx vitest run` | 192 files passed. 822 tests passed, 5 skipped, 0 failed |
| `npx vitest run lib/business-accounting lib/accountant` | 4 files passed, 53 tests passed |
| `npx vitest run lib/r2-browser-prefixes.test.ts lib/r2-vaults.test.ts lib/blog-publish-standards.test.ts` | 3 files passed, 24 tests passed |
| `node scripts/assert-db-target-safe.mjs --require-dev-marker` | Passed, non-production target |

## Clean installation and deployment artifact

- `npm install --package-lock-only --ignore-scripts` updated `package-lock.json` to match `package.json`.
- A clean copy installed with `npm ci`, exit code 0, adding 1004 packages. Installed versions: `next@16.3.3`, `sharp@0.35.6`, `zod@3.25.76`.
- A copy with `.vercelignore` applied installed with `npm ci`, exit code 0. The lockfile was unchanged afterward.
- In that deployment artifact, Prisma generation passed, TypeScript reported 0 errors, and `npm run build` succeeded on the second attempt with Next.js 16.3.3. The first attempt failed while loading Google Fonts in `app/layout.tsx`; the retry compiled successfully.
- The build output lists the owner accounting pages, accountant pages, invitation page, accountant APIs, business document and export downloads, and owner accounting download and import routes.
- The deployment artifact included `app/accountant`, `app/api/accountant`, `app/api/admin/accountant-access`, `components/accountant`, `lib/accountant`, and `prisma/migrations/20260609120000_accountant_portal`. Environment files and `.business-accounting-storage/` were excluded.
- During the artifact test run, the login rate-limit test exceeded the default 5 second timeout while other commands were running. Its timeout was increased to 30 seconds, and the accounting suites then passed.

## Requested scenarios

`lib/business-accounting/business-accounting.integration.test.ts`: 25 passed, 0 failed.

All 25 scenarios passed: proposed business, multiple brands, separate legal entities, registration with confirmed evidence, protected registration document, compliance obligation, dashboard progress, historical import, duplicate detection, invalid financial data, double counting, receipt attachment, equipment purchases, financial summaries, accountant invitation, entity restriction, revocation, anonymous access, client access, unauthorized downloads, accountant requests, export package, report totals, historical ownership, and existing client, finance, and gallery records.

## Hardening tests

`lib/business-accounting/hardening.integration.test.ts`: 22 passed, 0 failed.

| Area | Tests |
| --- | --- |
| Document security and quarantine | Quarantine and storage outside `public/`; quarantined documents hidden from accountants and exports; validation failures; versioning and invalid replacements; unknown IDs, other entities, unshared personal tax documents, and archived documents; expired package downloads and package scope |
| Accountant authentication | Invitation single use, concurrent acceptance, expiration and revocation; authenticator enrollment and invalid codes; login rate limiting; expired and ended sessions, revoked accounts, expired access; entity and brand scope; read-only review-note denial |
| Authorization | Anonymous and client-style requests on accountant APIs and exports; anonymous and accountant requests on owner-only endpoints; feature permissions; direct accountant receipt uploads blocked |
| Financial integrity | Exact decimal calculations; refunds, transfers, owner contributions and distributions; invoice and payment reconciliation without double counting; brand, entity, and unassigned separation with period boundaries; pre-formation imports remain unassigned after a later entity is created, with duplicate detection; export totals and CSV formula protection |

Synthetic records use unique prefixes and are deleted after each run.

## Browser workflows

`e2e/business-accounting.spec.ts` ran in installed Google Chrome against the local development server on `http://127.0.0.1:3317`.

Last run: 16 passed, 1 failed, 5 did not run.

Passed owner steps:
1. Create a proposed business
2. Assign a brand
3. Create a registration
4. Upload supporting evidence and release it from quarantine
5. Update registration status with evidence and owner confirmation
6. Create a compliance obligation
7. Create a financial account
8. Import historical transactions
9. Review and categorize expenses
10. Add equipment assets
11. Attach a supporting receipt
12. Open a tax-year workspace
13. Generate an accountant export and create a synthetic invitation

Passed accountant steps:
1. Accept a synthetic invitation, and reject reuse of the invitation
2. Configure authenticator access
3. Sign in using the accountant identity and authenticator code, after an invalid code was rejected

The next accountant step, viewing only authorized records, failed because accountant login returned 429. The login rate limit allows 8 attempts per 15 minutes from one address, and repeated suite runs reached that limit. The test was then changed to reuse the accountant session created by the authenticator login, but that version was not rerun because work paused.

The remaining accountant steps were not completed in the browser: view only authorized records, request missing documentation, download an authorized package, attempt unauthorized entity access, and confirm revocation ends access. The anonymous access check in this browser suite also did not run. Integration tests cover those authorization and revocation cases.

Synthetic browser records were removed after the run.

## Migration and row-level security

See `MIGRATION-RUNBOOK.md`. Bootstrap and upgrade rehearsals matched `prisma/schema.prisma` with no drift.

## Not verified

- Live Cloudflare R2 storage. The development environment has no R2 configuration, so local private storage was used.
- Production behavior.
