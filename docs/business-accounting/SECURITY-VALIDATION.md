# Security validation

Validation used synthetic records on the local database `brightline_business_accounting_dev` and isolated local storage in `.business-accounting-storage/`. No production bucket, production database, or real financial document was used.

## Document storage

The development environment has no Cloudflare R2 configuration and sets `BUSINESS_ACCOUNTING_LOCAL_STORAGE=1`. Storage checks therefore used isolated local private storage. Live R2 verification is unresolved.

| Check | Result |
| --- | --- |
| Upload authorization | Passed. Owner uploads require the owner session. Accountant business document uploads require `canUploadReceipts`. |
| Private storage | Passed. Files are stored under `.business-accounting-storage/accounting/`, outside `public/`. |
| Signature and size validation | Passed. Files with invalid contents, excessive size, unsupported extension, or mismatched declared type are rejected. |
| Versioning | Passed. A replacement creates a new version and preserves the previous version. An invalid replacement is refused and leaves the current version unchanged. |
| Access logs | Passed. Document downloads are recorded in `BusinessDocumentAccessLog`. |
| Short-lived downloads | Signed R2 URLs expire after 120 seconds. This could not be exercised against live R2. Local downloads are served by authorized routes. |
| Unauthorized record IDs | Passed. Unknown IDs return 404 to an authorized accountant and 401 to anonymous callers. |
| Cross-entity denial | Passed in integration tests and in the browser workflow. |
| Restricted personal tax documents | Passed. They remain hidden from accountants until the owner shares them. |
| Archived documents | Passed. Archived documents are unavailable to accountants. |
| Expired package downloads | Passed. Packages expire after 24 hours and are limited to their generator and current scope. |
| Public access to stored paths | Passed locally. Requests for stored file paths and storage directories returned 404. |

## Quarantine and release

Malware scanning is unavailable. Validated uploads now remain `QUARANTINED` with the reason “Validated and held in quarantine until the owner releases it. Malware scanning is unavailable.”

- Files are stored under `accounting/business-documents/quarantine/`.
- Only the owner can release a quarantined document with **Release from quarantine**.
- Files that failed validation have status `REJECTED` and cannot be released or restored.
- Accountants cannot download quarantined documents.
- Export packages include only documents with status `AVAILABLE`.
- Registration verification and receipt completeness count released documents.
- An archived document that was still awaiting release returns to quarantine when restored.
- Accountant uploads of business documents use the same upload path and remain quarantined.

The legacy direct receipt upload at `/api/accountant/receipts/upload-url` and `/api/accountant/receipts/finalize` has no quarantine state. Accountant sessions now receive 403 from both routes, including accountants whose permission allows uploads. Accountants can upload through Business documents, where files stay quarantined. This restriction is a production limitation until malware scanning is available.

## Accountant authentication

Automated tests in `lib/business-accounting/hardening.integration.test.ts` cover:

- Invitation acceptance, single use, concurrent acceptance, expiration, revocation, invalid tokens, and short passwords.
- Authenticator enrollment, missing code, invalid code, wrong password, and successful login with a valid code.
- Login rate limiting.
- Expired sessions, ended sessions, revoked accounts, and expired access.
- Entity scope and brand scope.
- Denial of review-note writes for read-only accountants.

New invitations set `canAddAccountingNotes` to false. Existing accountant permission rows are unchanged. Accountants without that permission cannot save review notes or change depreciation review status.

Starting authenticator setup again while it is enabled is refused. Disabling it requires a current authenticator code.

The browser workflow accepted a synthetic invitation, configured the authenticator, and signed in with the accountant identity and authenticator code. Browser confirmation that revocation ends the existing accountant session did not run. Integration tests cover revocation.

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

Integration tests send anonymous, client-style, accountant, and owner requests to these endpoints. Anonymous HTTP requests to owner document downloads, export downloads, import sources, accountant downloads, and accountant access administration returned 401.

## Production environment variable names

`ACCOUNTANT_SESSION_SECRET`, `ADMIN_SESSION_SECRET`, `NEXTAUTH_SECRET`, `ADMIN_ACCESS_CODE`, `DATABASE_URL`, `DIRECT_URL`, `R2_ENDPOINT`, `R2_REGION`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`.

Values are not recorded here.

## Row-level security

See `MIGRATION-RUNBOOK.md`. Roles without an applicable policy cannot read or change the new tables. The policy is granted to the role that applies the migration, so the production application role must be confirmed before release.
