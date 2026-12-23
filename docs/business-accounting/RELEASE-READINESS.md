# Release readiness — Studio OS Accounting & Compliance Center

Date: December 22–23, 2026. Branch `feat/business-accounting-center`, release branch `release/studio-os-accounting-20261222`.

**Decision: NO-GO for production migration and deployment.** Mandatory storage, scanning, and recovery blockers remain. Nothing was migrated or deployed to production. No production credentials were changed.

## 1. Summary

| Area | State |
| --- | --- |
| Application code | Complete for owner workflows; accountant uploads deliberately disabled |
| Private storage code | Dedicated accounting bucket per environment, no fallback to the photography bucket |
| Live private R2 | NOT VERIFIED. No bucket-scoped accounting credentials exist yet |
| Malware scanning | VERIFIED locally with ClamAV (EICAR rejected). UNAVAILABLE on Vercel serverless |
| Database migration | VERIFIED on isolated Neon branch; additive; existing data preserved |
| Least-privilege runtime role | VERIFIED on isolated Neon branch and locally; not applied to production |
| Development gates | All passed (see section 5) |
| Preview deployment | NOT PERFORMED. No isolated preview database or accounting storage exists |
| Production recovery branch | BLOCKED. Neon project is at its 10-branch limit |

## 2. Release modes

| Mode | Meaning | Available now |
| --- | --- | --- |
| Fully functional | Owner and accountant document workflows with live private storage and malware scanning | No |
| Restricted | Accounting center deployed; every upload stays quarantined and inaccessible because no scanner runs on Vercel; accountant uploads disabled; accountant invitations not created | Only after storage credentials, recovery branch, and owner approval |
| Disabled | Code shipped, migration applied, owner does not use document features | Same prerequisites as restricted |

In restricted mode the document vault accepts files but none can be previewed, downloaded, or exported, because no scan can clear them. There is no manual release. Registrations, finances, compliance calendar, tax-year workspaces, and accountant packages without documents still work.

## 3. Security verification

### Private storage (section 03)

Implemented in `lib/business-accounting/accounting-r2.ts` and `storage.ts`:

- Production uses `brightline-accounting-private-prod`; every other environment uses `brightline-accounting-private-dev`, selected by `VERCEL_ENV`.
- Configuration is refused when credentials are missing, when the bucket is `brightline-main` or equals `R2_BUCKET`, when the bucket does not match the environment, when any accounting public URL is set, or when the access key equals the photography `R2_ACCESS_KEY_ID`.
- Keys are limited to `accounting/business-documents/`, `accounting/exports/`, `accounting/receipts/`, `accounting/documents/`; `..` and backslashes are refused.
- Downloads go through authorized routes (owner session, or accountant session with entity, brand, and personal-tax checks). Signed URLs expire after 120 seconds and are returned with `Cache-Control: no-store`.
- `/api/media/public` refuses `accounting/` keys (HTTP 400 verified).
- Unit tests: `lib/business-accounting/accounting-r2.test.ts`, 6 passed.

Verified:

| Check | Result |
| --- | --- |
| Anonymous document download (`/api/admin/accounting/documents/x/download`) | 401 |
| Anonymous accountant download | 401 |
| Accountant cross-entity, restricted brand, personal tax, quarantined | Refused (integration and browser tests) |
| Unsigned S3 request to either private bucket | 400 |
| `r2.dev` request for an accounting key | 404 |

Not verified: live upload, signed download, expiry, and cleanup on `brightline-accounting-private-dev`. The available Cloudflare token lacks R2 permission and the local R2 keys return 401. `scripts/verify-accounting-r2-dev.ts` performs this verification with synthetic PDF, CSV, and PNG files once credentials exist. It refuses production. The public-access setting of both buckets was stated by the owner and was not independently confirmed through the Cloudflare API.

### Document security (section 04)

| Control | Implementation | Verified |
| --- | --- | --- |
| Type and content validation | Extension, MIME allowlist, magic bytes; no SVG or HTML | Yes |
| Size limits | Enforced before storage | Yes |
| Malware scan | ClamAV via `clamdscan` or `clamscan` (`lib/business-accounting/malware-scan.ts`) | Yes, locally |
| Clean | `AVAILABLE`, audit action `scan.clean` | Yes |
| Infected | `REJECTED`, audit action `scan.infected`; EICAR test file rejected | Yes |
| Scan failed | `QUARANTINED`, audit action `scan.failed` | Yes |
| Scanner unavailable | `QUARANTINED`, audit action `scan.unavailable` | Yes |
| Pending | `QUARANTINED` with "Held in quarantine until a malware scan completes." | Yes |
| Validation failure | `REJECTED`, audit action `scan.validation_rejected` | Yes |
| Access before clean scan | Owner and accountant preview and download return 409; exports exclude the file | Yes |
| Manual release | Removed. "Scan again" re-runs the scanner and never marks a file clean without it | Yes |
| Accountant uploads | Disabled unless the scanner is available and `canUploadReceipts` is granted; direct receipt upload routes return 403 for accountants | Yes |

Residual risk: Vercel serverless functions cannot run ClamAV. Production therefore runs in restricted mode until an external scanning service is approved and integrated.

### Authentication and authorization

Unchanged from the hardening pass and re-verified: invitation single use and expiry, TOTP with replay rejection, session fixation, 8-hour sessions, revocation, login rate limit (429 after 8 attempts), entity and brand scope, owner-only endpoints, anonymous and client-session denial. CSRF, MIME allowlists, and `lib/truth` locks are unchanged.

## 4. Database hardening (section 06)

### Findings

- Production connects as `neondb_owner`: not superuser, but `BYPASSRLS`, `CREATEROLE`, `CREATEDB`. Row-level security does not restrict it.
- Data API roles `anonymous`, `authenticated`, `authenticator` exist and hold no table privileges in `public`.
- Pre-existing migration drift: production has `20260828210000_drop_lead_studio_lead_bridge` applied, but that migration was reverted in the repository (`1a75ef7`, reverted in `4502403`). Production lacks `Lead.studioLeadId` while `prisma/schema.prisma` still declares it, so the legacy `/api/admin/leads` routes are expected to fail in production today. This predates the accounting release and does not block `prisma migrate deploy`, which only applies pending local migrations. Reconcile it in a separate change.

### Least-privilege runtime role

`scripts/db/runtime-role.sql` (idempotent, run as the owner after each migration):

- `brightline_runtime` NOLOGIN group: `SELECT, INSERT, UPDATE, DELETE` on public tables, sequence usage, default privileges for future tables, policy `app_runtime` on every RLS table. No access to `_prisma_migrations`. No `CREATE` on schema `public`.
- Login user (for example `brightline_app`): `NOBYPASSRLS NOCREATEDB NOCREATEROLE`, member of the group. The script refuses the owner role and refuses users with elevated attributes.
- Passwords are set separately and never stored in the repository.
- Migrations keep using the owner role through `DIRECT_URL`; the application uses the runtime role through the pooled `DATABASE_URL`.

### Rehearsal on isolated Neon branch

Branch `br-dark-tooth-ahpa8qd6` (`rehearse/studio-os-migrate`, copy of production from December 17, endpoint `ep-odd-term-ahbsrcyg`). A fresh branch could not be created because the project is at its 10-branch limit.

| Check | Result |
| --- | --- |
| `prisma migrate deploy` | Applied only `20261221190000_business_accounting_center` |
| Second deploy | No pending migrations; `migrate status` up to date |
| Migrations | 75 → 76 finished |
| Public tables | 99 → 126 |
| `StudioInvoice` | 12 → 12; 0 invoices assigned to an entity |
| `StudioClient` | 3 → 3; row checksum identical to current production |
| Data-modifying statements in migration | None (`UPDATE`, `DELETE`, `TRUNCATE`, `DROP TABLE`, `DROP COLUMN` absent) |
| RLS on accounting tables | Enabled and forced |
| Runtime role script | Applied twice without error; 41 `app_runtime` policies |
| Prisma through pooler as `brightline_app` | Reads Studio OS and accounting tables; transactional create and update rolled back cleanly |
| DDL as runtime role | Denied (`permission denied for schema public`, `must be owner of table`) |
| `_prisma_migrations` as runtime role | Denied |
| Data API roles | No access to accounting tables |

Locally, as `brightline_app_local` (NOBYPASSRLS):

| Check | Result |
| --- | --- |
| Accounting integration and hardening suites | 48 passed |
| Playwright owner, accountant, anonymous, and client workflows | 26 passed |
| Role with table grants but no policy | Reads 0 rows; insert violates RLS policy |

The rehearsal branch now contains the accounting tables and roles `brightline_runtime` and `brightline_app`. Its data is a December 17 copy of production. Delete it or reset it when it is no longer needed; it is not a recovery point.

## 5. Development gates (section 08)

| Gate | Result |
| --- | --- |
| Clean `npm ci` | Passed |
| `npx tsc --noEmit` | 0 errors (after a fresh build; stale `.next/types` from an older build produced errors that disappeared on rebuild) |
| ESLint | 0 errors, 92 warnings in unrelated files |
| `npx prisma validate` | Passed |
| Full Vitest | See `TEST-RESULTS.md` |
| `npm run build` | Passed, 53 static pages |
| Accounting integration tests | 48 passed, as owner role and as runtime role |
| Playwright accounting workflows | 26 passed in installed Chrome, as runtime role |
| Public pages `/`, `/work`, `/galleries`, `/services`, `/about`, `/contact`, `/client`, `/admin/login`, `/accountant/login` | 200; top navigation brand text unchanged |
| Anonymous `/admin/accounting`, `/accountant` | 307 to login |
| ClamAV EICAR and clean file | Rejected and cleared |
| Live private R2 dev storage | NOT VERIFIED |
| Export integrity | Verified by tests (totals, CSV formula protection, quarantined exclusion) |
| Migration rehearsal | Passed on isolated Neon branch |

## 6. Production branch recommendation (section 05)

| Branch | Relation to production | Recommendation |
| --- | --- | --- |
| Production deployment `dpl_4wXDvjUmxnibw35NAYenSKf3zqSs` | CLI deploy of `feat/editorial-os-brightline-links` at `06e9c0e` | Source of truth for what is live |
| `feat/editorial-os-brightline-links` | Is production | Integration base |
| `feat/business-accounting-center` | Contains `06e9c0e`; ahead only | Feature source |
| `studio-os-cms-production-20260425` | 98 commits behind production, 6 commits not in production | Review its 6 fixes separately before any merge |
| `main` | Stale (March 2026); 133 conflicts | Do not merge into `main` for this release |

Release branch `release/studio-os-accounting-20261222` starts from the feature branch, which fast-forwards from production `06e9c0e`. The pull request targets `feat/editorial-os-brightline-links`. No force push, no conflict resolution, no discarded functionality.

Vercel Git settings still name `main` as the production branch while production is deployed by CLI. Align this deliberately in a later change (for example, a reviewed pull request that brings `main` up to the production lineage). Do not reset `main`.

## 7. Infrastructure inventory (no secrets)

| Resource | Identifier | Notes |
| --- | --- | --- |
| Vercel project | `brightline`, `prj_0enO0mw7g3Sec9vniRQ0POVajPQU` | Hobby plan |
| Production deployment | `dpl_4wXDvjUmxnibw35NAYenSKf3zqSs` | CLI, `06e9c0e` |
| Neon project | `sparkling-shadow-45459849` | Free plan, 10/10 branches, 6-hour history |
| Neon production branch | `br-broad-night-ahm7260a`, endpoint `ep-icy-field-ahhobt3q` | Role `neondb_owner` |
| Neon rehearsal branch | `br-dark-tooth-ahpa8qd6`, endpoint `ep-odd-term-ahbsrcyg` | Accounting migration and runtime role applied |
| R2 photography bucket | `brightline-main` | Public `r2.dev`; never used for accounting |
| R2 accounting buckets | `brightline-accounting-private-prod`, `brightline-accounting-private-dev` | Created by owner; scoped credentials pending |
| `ACCOUNTANT_SESSION_SECRET` | Vercel Production | Present (owner-provided; not changed) |
| `ACCOUNTING_R2_BUCKET`, `ACCOUNTING_R2_ACCESS_KEY_ID`, `ACCOUNTING_R2_SECRET_ACCESS_KEY`, optional `ACCOUNTING_R2_ENDPOINT` | Vercel Production and Preview | Missing; production env validation lists them as required |
| `CLAMDSCAN_PATH`, `CLAMD_CONFIG`, `CLAMSCAN_PATH`, `CLAMAV_DATABASE_DIR` | Local only | Not applicable on Vercel |

## 8. Blockers

Mandatory before any production migration or deployment:

1. **Scoped accounting R2 credentials.** Create two Cloudflare R2 API tokens with Object Read & Write limited to one bucket each. Set the `ACCOUNTING_R2_*` variables in Vercel Production (prod bucket) and Preview (dev bucket), and locally for the dev bucket. Then run `npx tsx scripts/verify-accounting-r2-dev.ts`.
2. **Recovery branch.** Free a Neon branch slot (owner chooses which archived preview branch to delete) or upgrade, then create a recovery branch from production immediately before migrating.
3. **Scanning decision.** Approve restricted mode (uploads inaccessible in production) or approve an external scanning service to integrate.
4. **Owner approval** for the production migration and deployment.

Strongly recommended before release:

5. Switch production `DATABASE_URL` to a runtime role created with `scripts/db/runtime-role.sql`, after a preview verifies it. Keep `DIRECT_URL` on the owner role.
6. Protected preview deployment using the rehearsal (or a fresh) Neon branch and the dev accounting bucket.

Tracked separately: `Lead.studioLeadId` drift, 92 ESLint warnings, `npm audit` findings, historical migration replay order.

## 9. Migration, deployment, and rollback plan

1. Resolve blockers 1–4.
2. Create Neon recovery branch `pre-accounting/<date>` from `br-broad-night-ahm7260a`; record its ID.
3. Fingerprint production: migration count and checksum, row counts and checksums for invoices, clients, projects, payments, expenses.
4. `npx prisma migrate deploy` with the owner `DIRECT_URL`; then `npx prisma migrate status`.
5. `psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -v app_user=brightline_app -f scripts/db/runtime-role.sql` (if adopting the runtime role); set its password in Neon; update Vercel `DATABASE_URL` only after preview verification.
6. Compare the fingerprint. Existing rows must be unchanged.
7. Deploy once (Hobby budget): `vercel deploy --prod` from the release branch.
8. Smoke test: public pages, owner login, `/admin/accounting`, anonymous 401/307, `/api/media/public` refusing `accounting/`, one synthetic upload showing quarantine (restricted mode), then delete it.

Rollback:

- Application: `vercel rollback` or promote `dpl_4wXDvjUmxnibw35NAYenSKf3zqSs`. The migration is additive, so the previous build runs against the migrated schema.
- Database: only if the migration corrupted data, restore from the recovery branch. Reverting code does not reverse the migration.
- Runtime role: revert `DATABASE_URL` to the previous value.
- Storage: accounting objects live only in the private buckets; deleting them is never part of rollback.

## 10. Navigation

- Owner: `https://brightlinephotography.com/admin/login` → admin sidebar **Accounting & Compliance** → `/admin/accounting`. The center's top bar lists Overview, Businesses, Registrations, Accounts, Transactions, Invoices, Payments, Expenses, Receipts, Assets, Tax years, Compliance, Documents, Reports & exports, Accountant access, and Settings.
- Accountant: `https://brightlinephotography.com/accountant/login`, after accepting an invitation link `/accountant/invite/<token>`.
- Local development: `npm run dev`, then `http://localhost:3000/admin/accounting` (the e2e suite uses port 3317).

These URLs serve the accounting center only after the production release.
