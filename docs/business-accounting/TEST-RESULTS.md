# Test results

All commands ran in `/Users/kiril/Projects/worktrees/brightline-business-accounting` on branch `feat/business-accounting-center`, against the local database `brightline_business_accounting_dev`. Results are from December 21, 2026.

## Requested scenarios

`npx vitest run lib/business-accounting/business-accounting.integration.test.ts`: 25 passed, 0 failed.

| # | Scenario | Result |
| --- | --- | --- |
| 1 | Create a proposed business | Passed |
| 2 | Create and associate multiple brands | Passed |
| 3 | Maintain separate legal entities | Passed |
| 4 | Register a business only with confirmed evidence | Passed |
| 5 | Upload and retrieve a protected registration document | Passed |
| 6 | Create a compliance obligation | Passed |
| 7 | Calculate dashboard progress from actual records | Passed |
| 8 | Import historical transactions | Passed |
| 9 | Detect duplicate CSV imports | Passed |
| 10 | Reject invalid financial data | Passed |
| 11 | Prevent financial double counting | Passed |
| 12 | Attach a receipt to a transaction | Passed |
| 13 | Record equipment purchases | Passed |
| 14 | Generate accurate financial summaries | Passed |
| 15 | Create an accountant invitation | Passed |
| 16 | Restrict accountant access by entity | Passed |
| 17 | Revoke accountant access | Passed |
| 18 | Prevent anonymous access | Passed |
| 19 | Prevent client access | Passed |
| 20 | Prevent unauthorized file downloads | Passed |
| 21 | Create and resolve accountant requests | Passed |
| 22 | Generate an accountant export package | Passed |
| 23 | Verify report totals against source records | Passed |
| 24 | Preserve historical transaction ownership | Passed |
| 25 | Confirm existing client, finance and gallery workflows remain functional | Passed |

The test creates synthetic records with a unique prefix and deletes them afterward. Scenario 19 sends requests with client-style cookies and forged session cookies and confirms they are rejected. Scenario 25 creates synthetic client, project, invoice, payment, and expense records, reads them back, and checks that gallery tables exist.

`npx vitest run lib/business-accounting lib/accountant`: 3 files passed, 31 tests passed.

## Full test suite

`npx vitest run`: 187 files passed, 1 failed, 3 skipped. 781 tests passed, 2 failed, 23 skipped.

The 2 failures are in `lib/r2-browser-prefixes.test.ts`. The received MiroTech site prefixes include `_trash/`, which the expected lists omit. That file and the prefix implementation are unchanged from commit `06e9c0e`.

## Validation

| Command | Result |
| --- | --- |
| `npx prisma validate` | Passed |
| `npx tsc --noEmit` | Failed with 21 errors, all in files unchanged from `06e9c0e`: multipart upload routes, `SharedJournalArticleView.tsx`, `blog-publish-standards.test.ts`, `lib/modules/assets/process.ts`, `bulk-import-service.ts`, and `completion-queue.ts`. No errors in business accounting or accountant files. |
| `npm run lint` | Failed with 1 error and 95 warnings. The error is in `app/admin/(dashboard)/galleries/[id]/gallery-detail.tsx`, unchanged from `06e9c0e`. |
| ESLint on business accounting, accountant, navigation, and finance files | Passed with 0 errors and 2 warnings in the existing `app/accountant/(portal)/export-download-link.tsx`. |
| `npm run build` | Passed. All new owner, accountant, and download routes are listed in the build output. `next.config.ts` sets `ignoreBuildErrors: true`. |
| `prisma migrate diff` against the development database | No difference |
| Migration rehearsal on a separate local database | Applied successfully, no drift |
| `node scripts/check-migration-safety.mjs --diff-only` | Passed. It does not include untracked files, so the new migration was inspected directly and contains no destructive statements. |
| `node scripts/check-migration-safety.mjs` | Failed because the historical migration `20260220011714_brightline_naming_system` contains `DROP TABLE`. |
| `node scripts/assert-db-target-safe.mjs --require-dev-marker` | Passed, non-production target |

## Local HTTP and browser checks

- Anonymous requests to `/admin/accounting` and `/admin/accounting/businesses` redirected to `/admin/login`.
- Anonymous requests to `/accountant` and `/accountant/requests` redirected to `/accountant/login`.
- Anonymous requests to accountant payment, legacy download, and business document download APIs returned 401.
- With an owner session, all 17 owner accounting pages, the accountant portal pages including requests, registrations, tax years, packages, documents, and settings, `/studio/finance`, and `/admin/business` returned 200.
- The admin dashboard navigation showed **Accounting & Compliance**.
- In the browser, the overview showed the demonstration brands and empty states. The businesses page showed both demonstration brands as unassigned with legal structure undecided. Submitting **Create proposed business** created a synthetic profile with status Proposed and its checklist. The synthetic profile was deleted afterward.
- The accountant requests page showed the new navigation items and the request form.

## Not verified

- Live Cloudflare R2 storage for business documents. Local private storage was used.
- Playwright end-to-end suite.
- Production behavior.
