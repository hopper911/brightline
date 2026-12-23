# Security validation

Validation used synthetic records on the local database `brightline_business_accounting_dev` and isolated local storage in `.business-accounting-storage/`. No real financial document was uploaded. Production storage was not modified. Production database checks were read-only.

## Document storage

The development environment has no Cloudflare R2 configuration and sets `BUSINESS_ACCOUNTING_LOCAL_STORAGE=1`. Storage checks used isolated local private storage. Live R2 verification is unresolved.

| Check | Result |
| --- | --- |
| Upload authorization | Passed. Owner uploads require the owner session. Accountant business document uploads are refused with 403. |
| File type, signature, and size validation | Passed. Files with invalid contents, excessive size, unsupported extension, or mismatched declared type are rejected. |
| Private storage | Passed locally. Files are stored under `.business-accounting-storage/accounting/`, outside `public/`. |
| Versioning | Passed. A replacement creates a new version and preserves the previous version. An invalid replacement is refused and leaves the current version unchanged. |
| Access logs | Passed. Document downloads are recorded in `BusinessDocumentAccessLog`, and downloads and exports are recorded in the accountant audit log. |
| Short-lived downloads | Signed R2 URLs expire after 120 seconds. This could not be exercised against live R2. Local downloads are served by authorized routes. |
| Unauthorized record IDs | Passed. Unknown IDs return 404 to an authorized accountant and 401 to anonymous callers. |
| Cross-entity denial | Passed in integration tests and in the accountant browser workflow. |
| Restricted brand | Passed in the accountant browser workflow. A document assigned to a brand outside the invitation was hidden and its download was refused. |
| Restricted personal tax documents | Passed. They remain hidden from accountants until the owner shares them. |
| Archived documents | Passed. Archived documents are unavailable to accountants. |
| Expired package downloads | Passed. Packages expire after 24 hours and are limited to their generator and current scope. |
| Public media route | Passed. `/api/media/public` returned 400 for a key under `accounting/business-documents/`, locally and on production. `accounting/` is listed as a private prefix in `lib/media-key-access.ts`. |
| Public access to stored paths | Passed locally. Requests for stored file paths and storage directories returned 404. |

### Private accounting buckets (December 23)

Accounting storage no longer uses `brightline-main`. `lib/business-accounting/accounting-r2.ts` requires `brightline-accounting-private-prod` in production and `brightline-accounting-private-dev` elsewhere, with credentials distinct from the photography credentials, and refuses any accounting public URL. `lib/business-accounting/accounting-r2.test.ts` covers each refusal (6 passed).

| Item | Observation |
| --- | --- |
| Unsigned S3 request to either private bucket | 400 |
| `r2.dev` request for an accounting key | 404 |
| Bucket-scoped accounting credentials | Not configured yet |
| Live upload, signed download, expiry, cleanup | NOT VERIFIED. Run `npx tsx scripts/verify-accounting-r2-dev.ts` once dev credentials exist |
| Bucket public-access setting | Stated by the owner as disabled; not confirmed through the Cloudflare API because the available token lacks R2 permission |

## Quarantine and malware scanning

ClamAV 1.5.5 scans every validated upload (`lib/business-accounting/malware-scan.ts`, using `clamdscan` with a private `clamd`, or `clamscan`). Scan results are recorded in `BusinessDocumentAccessLog`.

| Result | Status | Audit action |
| --- | --- | --- |
| Clean | `AVAILABLE` | `scan.clean` |
| Infected (EICAR test file verified) | `REJECTED` | `scan.infected` |
| Scanner error or timeout | `QUARANTINED` | `scan.failed` |
| Scanner not installed | `QUARANTINED` | `scan.unavailable` |
| Validation failure | `REJECTED` | `scan.validation_rejected` |

- Quarantined files cannot be previewed or downloaded by the owner (409) or accountants (404), and export packages exclude them. The legacy key download route also refuses them.
- Manual release was removed. **Scan again** re-runs the scanner; it cannot mark a file clean without a clean result.
- Accountant uploads are refused unless the scanner is available and the accountant has `canUploadReceipts`; the accountant upload form stays removed. The direct receipt routes return 403 for accountant sessions and, for owner callers, require a clean scan before finalizing.
- Residual risk: Vercel serverless functions cannot run ClamAV. Production uploads therefore stay quarantined and inaccessible (restricted mode) until an approved scanning service is integrated.

## Accountant authentication

Automated tests in `lib/business-accounting/hardening.integration.test.ts` and the browser suite cover:

- Invitation acceptance, single use, concurrent acceptance, expiration, revocation, invalid tokens, and short passwords.
- Authenticator enrollment, missing code, invalid code, wrong password, and successful login with a valid code.
- Authenticator code replay. A code accepted for one login is rejected when submitted again.
- Session fixation. Login issues a new signed session and ignores a session cookie supplied by the request.
- Login rate limiting, allowing 8 attempts per 15 minutes from one address and returning 429 afterward.
- Expired sessions, ended sessions, revoked accounts, and expired access.
- Entity scope and brand scope.
- Denial of review-note writes for read-only accountants.

New invitations set `canAddAccountingNotes` to false. Accountants without that permission cannot save review notes or change depreciation review status.

Starting authenticator setup again while it is enabled is refused. Disabling it requires a current authenticator code.

The browser workflow used a real accountant session for every accountant step, including revocation, which invalidated the existing session and prevented a new login.

## Authorization audit

| Surface | Protection |
| --- | --- |
| `app/api/accountant/*` data, export, document, receipt, and download routes | `getAccountantPortalContextFromRequest`, feature permissions, and entity or brand scope |
| `/api/accountant/business-documents/[id]/download` and `/api/accountant/business-exports/[id]` | `serveBusinessDocument` and `serveExportPackage` |
| `/api/accountant/login` | Public login endpoint with rate limiting |
| `/api/admin/accounting/imports/[id]/source` and `/api/admin/accountant-access` | `authorizeAdminRequest` |
| `/api/admin/accounting/documents/[id]/download` and `/api/admin/accounting/exports/[id]` | Owner authorization in the download handlers |
| Server actions in `lib/business-accounting/actions.ts` | `requireOwner` for owner actions and `requirePortal` with scope checks for shared actions |
| `/accountant/invite/[token]` | Invitation token must be unused, unexpired, and not revoked |
| Owner pages under `/admin/accounting` | Admin dashboard layout and `proxy.ts` |
| Accountant portal pages | Accountant portal layout and `proxy.ts` |

Anonymous and client-style requests to accountant APIs, document downloads, export downloads, and owner endpoints were refused in integration tests and in the browser.

## Production environment variable names

`ACCOUNTANT_SESSION_SECRET` (present), `ADMIN_SESSION_SECRET`, `NEXTAUTH_SECRET`, `ADMIN_ACCESS_CODE`, `DATABASE_URL`, `DIRECT_URL`, `R2_*` for photography, and `ACCOUNTING_R2_BUCKET`, `ACCOUNTING_R2_ACCESS_KEY_ID`, `ACCOUNTING_R2_SECRET_ACCESS_KEY` (missing). Values are not recorded here.

## Row-level security

Production connects as `neondb_owner`, which has `BYPASSRLS`. `scripts/db/runtime-role.sql` creates a least-privilege runtime role without `BYPASSRLS`; it was verified on the isolated Neon branch and locally (48 integration tests and 26 browser tests passed under it, a role without a policy read 0 rows). See `RELEASE-READINESS.md` section 4 and `MIGRATION-RUNBOOK.md`.
