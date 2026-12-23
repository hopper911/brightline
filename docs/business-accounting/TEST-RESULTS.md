# Test results

All commands ran in `/Users/kiril/Projects/worktrees/brightline-business-accounting` on branch `feat/business-accounting-center`, against the local database `brightline_business_accounting_dev`. Results were refreshed on December 23, 2026, after the private storage, malware scanning, and runtime role changes.

## Baseline at `06e9c0e`

| Check | Baseline |
| --- | --- |
| `npx tsc --noEmit` | 21 errors |
| `npm run lint` | 1 error, 95 warnings |
| `lib/r2-browser-prefixes.test.ts` | 2 failing tests |
| `npm ci` | Failed because `package-lock.json` did not match `package.json` |

## Final validation

| Command | Result |
| --- | --- |
| Clean `npm ci` in the worktree | Passed, exit code 0 |
| `npx prisma validate` | Passed |
| `npx tsc --noEmit` | Passed, 0 errors after a fresh build. Before the rebuild, stale `.next/types` from an older Next.js build produced 575 errors, all inside `.next/` |
| `npx eslint .` | 0 errors, 92 warnings in unrelated files |
| `npx vitest run`, clean environment | 193 files: 190 passed, 3 skipped. 812 tests passed, 23 skipped, 0 failed |
| `npx vitest run`, with `DATABASE_URL` set to the local accounting database as the runtime role | 193 files passed. 830 tests passed, 5 skipped, 0 failed |
| `lib/business-accounting/accounting-r2.test.ts` | 6 passed |
| Accounting integration and hardening suites | 48 passed as owner role; 48 passed as runtime role `brightline_app_local` (NOBYPASSRLS) |
| `npm run build` | Passed. Compiled successfully and generated 53 static pages |
| Playwright `e2e/business-accounting.spec.ts` | 26 passed, 0 failed, in installed Chrome, server running as runtime role |
| ClamAV | EICAR rejected (`Eicar-Test-Signature`); clean PDF cleared |
| Public pages on the local server | `/`, `/work`, `/galleries`, `/services`, `/about`, `/contact`, `/client`, `/admin/login`, `/accountant/login` returned 200. `/journal` returned 404 locally and on production |

### Skipped tests

The skipped tests are Studio OS database integration tests that run only against the verified `studio-os-dev` database. This worktree uses the isolated accounting development database, so each skip remains justified.

| File | Reason |
| --- | --- |
| `lib/modules/onboarding/day05.db.integration.test.ts` | Skips when not on studio-os-dev |
| `lib/modules/assets/day06.db.integration.test.ts` | Skips when not on studio-os-dev |
| `lib/modules/galleries/day07.db.integration.test.ts` | Skips when not on studio-os-dev |
| `lib/modules/studio-ai/day08.db.integration.test.ts` | Skips when not on studio-os-dev |
| `lib/modules/automation/day11.db.integration.test.ts` | `DATABASE_URL` is not the verified studio-os-dev endpoint |

## Requested scenarios

`lib/business-accounting/business-accounting.integration.test.ts`: 25 passed, 0 failed.

All 25 scenarios passed: proposed business, multiple brands, separate legal entities, registration with confirmed evidence, protected registration document, compliance obligation, dashboard progress, historical import, duplicate detection, invalid financial data, double counting, receipt attachment, equipment purchases, financial summaries, accountant invitation, entity restriction, revocation, anonymous access, client access, unauthorized downloads, accountant requests, export package, report totals, historical ownership, and existing client, finance, and gallery records.

## Hardening tests

`lib/business-accounting/hardening.integration.test.ts`: 23 passed, 0 failed, including EICAR rejection and unavailable-scanner quarantine.

| Area | Tests |
| --- | --- |
| Document security and quarantine | Quarantine and storage outside `public/`; quarantined documents hidden from accountants and exports; owner preview and download of quarantined documents refused, including the legacy key route; validation failures; versioning and invalid replacements; unknown IDs, other entities, unshared personal tax documents, and archived documents; expired package downloads and package scope |
| Accountant authentication | Invitation single use, concurrent acceptance, expiration and revocation; authenticator enrollment and invalid codes; authenticator code replay rejected; session fixation rejected; login rate limiting; expired and ended sessions, revoked accounts, expired access; entity and brand scope; read-only review-note denial |
| Authorization | Anonymous and client-style requests on accountant APIs and exports; anonymous and accountant requests on owner-only endpoints; feature permissions; direct accountant receipt uploads blocked |
| Financial integrity | Exact decimal calculations; refunds, transfers, owner contributions and distributions; payment processing fees counted as expenses; missing receipts and records needing review counted; invoice and payment reconciliation without double counting; brand, entity, and unassigned separation with period boundaries; pre-formation imports remain unassigned after a later entity is created, with duplicate detection; export totals and CSV formula protection |

## Browser workflows

`e2e/business-accounting.spec.ts` ran in installed Google Chrome against the local development server on `http://localhost:3317`.

Result: 26 passed, 0 failed.

The suite uses synthetic identities with the prefix `bae2e-`. Before the owner login and after the rate-limit test, it deletes only localhost login counters in the isolated development database. Production rate limits and their configuration are unchanged. Accountant steps after login reuse the session saved after authenticator login.

Owner steps, all passed:
1. Create a proposed business
2. Assign a brand
3. Create a registration
4. Upload supporting evidence; it is scanned and cleared. If a file is quarantined, confirm preview and download return 409 and choose **Scan again**
5. Update registration status with evidence and owner confirmation
6. Create a compliance obligation
7. Create a financial account
8. Import historical transactions
9. Review and categorize expenses
10. Add equipment assets
11. Attach a supporting receipt
12. Open a tax-year workspace
13. Generate an accountant export and create a synthetic invitation limited to one entity and one brand

Accountant steps, all passed with an accountant session:
1. Accept a synthetic invitation, and reject reuse of the invitation
2. Configure authenticator access
3. Reject an invalid authenticator code, sign in with the accountant identity and a valid code, and reject reuse of that code
4. View authorized businesses, permitted documents, registrations, transactions, and tax-year documents, while other entities, the restricted brand, personal tax documents, and quarantined documents stay hidden
5. Create an information request, and see the owner's response after the owner resolves it
6. Download an authorized package
7. Attempt access to another entity, a restricted brand, a personal tax document, quarantined documents, owner-only endpoints, expense changes, notes, and receipt uploads; all were refused
8. Reject an expired invitation
9. Confirm that owner revocation invalidates the existing session and blocks a new login
10. Reject an expired accountant session
11. Enforce login rate limiting with 429 after 8 attempts

Anonymous and client checks, both passed:
- Anonymous visitors are redirected from owner and accountant pages, and anonymous requests to accounting APIs, downloads, and exports are refused.
- Client-style session cookies cannot open accountant pages or download accounting records.

Synthetic browser records and unreferenced local synthetic storage files were removed after testing.

## Migration and row-level security

See `MIGRATION-RUNBOOK.md`. Bootstrap and upgrade rehearsals matched `prisma/schema.prisma`. The migration also applied successfully to a local copy of the production database and preserved existing records.

## Live private R2 (December 23)

`npx tsx --env-file=.env.accounting-r2.local scripts/verify-accounting-r2-dev.ts` against `brightline-accounting-private-dev`, using a separate temporary token (`brightline-accounting-local-verify`, Object Read & Write on the dev bucket only, 24-hour expiry) pulled from the `brightline-portal` Development environment into a mode-700 temporary directory. The bucket name and endpoint form were checked before any file was written; no production storage reference was present. 16 of 16 checks passed:

| Check | PDF | CSV | PNG |
| --- | --- | --- | --- |
| Upload | Pass | Pass | Pass |
| Authenticated read, bytes identical | Pass | Pass | Pass |
| Unsigned read | Denied, HTTP 400 | Denied, HTTP 400 | Denied, HTTP 400 |
| Signed read (120 s), bytes identical | HTTP 200 | HTTP 200 | HTTP 200 |
| Cleanup | Pass | Pass | Pass |

Expired signed URL (1 s, requested after 2.5 s): denied, HTTP 403. An independent listing afterwards found 0 objects under the verification prefix.

The same listing found 3 objects in the dev bucket, all `accounting/business-documents/quarantine/2026/12/<uuid>-release-verify.pdf`, byte-identical (SHA-256) to the 45-byte synthetic PDF used by the preview checks, created at the times of those three runs, and referenced by no database record. They were deleted and confirmed absent; the dev bucket now holds 0 accounting objects. Public `r2.dev` access for an accounting key was previously verified as 404 and was not re-tested. The temporary download and the local credential file were deleted with overwrite after the run.

## Protected preview (December 23)

Release candidate `b0dfde1` on the protected `brightline-portal` preview with the rehearsal database and dev bucket: 44 of 44 checks passed. See `RELEASE-READINESS.md` section 12.

## Production (December 23)

After the authorized migration: fingerprint of all 98 existing tables and the migration history identical before and after; runtime role grants complete. Smoke test on `dpl_2Tr8rVuKRRe8LzdzHjh7EKxu96Ts`: 22 of 23 checks passed. The remaining one was a header check with a wrong expectation; the header is identical to the previous deployment. Results: public pages 200, anonymous access refused, 52 operator and accounting pages 200, invitations and direct provisioning refused, synthetic upload quarantined with download 409, no manual release, sessions only as `brightline_app`. See `RELEASE-READINESS.md` section 14.

## Not verified

- Malware scanning on Vercel. Serverless functions cannot run ClamAV; production runs in restricted mode, where unscanned documents stay inaccessible.
