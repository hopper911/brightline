# Release readiness — Studio OS Accounting & Compliance Center

Date: December 22–23, 2026. Branch `feat/business-accounting-center`, release branch `release/studio-os-accounting-20261222` (release candidate `b0dfde1` plus this documentation update), draft PR #8.

**Status: RELEASED to production in restricted mode on December 23, 2026, with the owner's authorization (section 14).** The accounting migration is applied, existing records are unchanged, and deployment `dpl_2Tr8rVuKRRe8LzdzHjh7EKxu96Ts` serves the accounting center with unscanned documents inaccessible, no manual release, and accountant uploads, invitations, and direct provisioning refused.

## 1. Summary

| Area | State |
| --- | --- |
| Application code | Complete for owner workflows; accountant uploads deliberately disabled |
| Private storage code | Dedicated accounting bucket per environment, no fallback to the photography bucket |
| Live private R2 | VERIFIED. `scripts/verify-accounting-r2-dev.ts` 16/16 on `brightline-accounting-private-dev`; also store and read back through the protected preview |
| Malware scanning | VERIFIED locally with ClamAV (EICAR rejected). UNAVAILABLE on Vercel serverless |
| Database migration | VERIFIED on isolated Neon branch; additive; existing data preserved |
| Least-privilege runtime role | LIVE in production since December 23 (`brightline_app`); verified on preview and rehearsal |
| Development gates | All passed (see section 5) |
| Preview deployment | VERIFIED. Protected preview on the rehearsal database and dev bucket, 32 checks plus quarantine checks passed (section 12) |
| Accountant invitations | Disabled in restricted mode by `BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS` (unset) |
| Database credentials | Rotated December 23 after exposure of the shared owner password (section 11) |
| Production recovery branch | One Neon slot free (9/10). Create the branch immediately before migrating |

## 2. Release modes

| Mode | Meaning | Available now |
| --- | --- | --- |
| Fully functional | Owner and accountant document workflows with live private storage and malware scanning | No |
| Restricted | Accounting center deployed; every upload stays quarantined and inaccessible because no scanner runs on Vercel; accountant uploads disabled; accountant invitations refused in code | Approved by the owner; awaiting final authorization |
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

Verified on the protected preview (December 23): an owner upload was stored in `brightline-accounting-private-dev` and read back by "Scan again". The code refuses any bucket other than the dev bucket outside production, so a successful store proves the preview used the dev bucket; the bucket variable itself is a write-only Vercel secret.

Live script run (December 23): `scripts/verify-accounting-r2-dev.ts` with a separate temporary token limited to the dev bucket passed 16/16: upload, byte-identical authenticated read, unsigned read denied (HTTP 400), byte-identical signed read (HTTP 200), expired signed URL denied (HTTP 403), and cleanup, for synthetic PDF, CSV, and PNG files. An independent listing confirmed the verification objects were gone. In restricted mode no file can be downloaded, so signed URLs are not reachable in production until scanning exists. The public-access setting of both buckets was stated by the owner and was not independently confirmed through the Cloudflare API.

Production has no `ACCOUNTING_R2_ENDPOINT`; the code falls back to the existing `R2_ENDPOINT`, which is the same Cloudflare account endpoint.

The three 45-byte synthetic PDFs left by the preview checks were identified by key (`…-release-verify.pdf`), SHA-256 match with the synthetic file, creation time, and absence of any database reference, then deleted and confirmed absent. The dev bucket holds 0 accounting objects.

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

Accountant invitations are refused unless `BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS="1"`: both creating and accepting an invitation throw a 403 business error, and the owner page shows "Accountant invitations are disabled in restricted release mode" instead of the form (integration test "refuses to create or accept invitations in restricted release mode"; verified on the preview). The owner-only `POST /api/admin/accountant-access` route, which created accountant logins directly without an invitation, follows the same gate and returns 403 in restricted mode (`b0dfde1`; integration test and preview verified). The variable is not set in Preview or Production. Production has 0 accountant accounts.

Accountant logout clears the session cookie but does not invalidate the signed token server-side; a captured token stays valid until its 8-hour expiry unless the owner ends sessions. This behaviour is unchanged from the current production code and cannot be reached in restricted mode because no accountant account can exist. Fix it (for example, increment `sessionVersion` on logout) before enabling accountant access.

Unchanged from the hardening pass and re-verified: invitation single use and expiry, TOTP with replay rejection, session fixation, 8-hour sessions, revocation, login rate limit (429 after 8 attempts), entity and brand scope, owner-only endpoints, anonymous and client-session denial. CSRF, MIME allowlists, and `lib/truth` locks are unchanged.

## 4. Database hardening (section 06)

### Findings

- Until December 23, production connected as `neondb_owner`: not superuser, but `BYPASSRLS`, `CREATEROLE`, `CREATEDB`. It now connects as `brightline_app` (section 11).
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
| Accounting integration and hardening suites | 48 passed (49 with the invitation-gate test added December 23) |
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
| Accounting integration tests | 49 passed plus 6 storage unit tests (December 23, with ClamAV running, at `b0dfde1`); `tsc` 0 errors; ESLint 0 errors on changed files |
| Playwright accounting workflows | 26 passed in installed Chrome, as runtime role |
| Public pages `/`, `/work`, `/galleries`, `/services`, `/about`, `/contact`, `/client`, `/admin/login`, `/accountant/login` | 200; top navigation brand text unchanged |
| Anonymous `/admin/accounting`, `/accountant` | 307 to login |
| ClamAV EICAR and clean file | Rejected and cleared |
| Live private R2 dev storage | 16/16 (`scripts/verify-accounting-r2-dev.ts`) |
| Export integrity | Verified by tests (totals, CSV formula protection, quarantined exclusion) |
| Migration rehearsal | Passed on isolated Neon branch |

## 6. Production branch recommendation (section 05)

| Branch | Relation to production | Recommendation |
| --- | --- | --- |
| Production deployment `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG` | Redeploy of `06e9c0e` (`feat/editorial-os-brightline-links`) with the runtime role | Source of truth for what is live |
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
| Production deployment | `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG` | Redeploy of `06e9c0e`, December 23 |
| Vercel preview project | `brightline-portal`, `prj_e2HzfijbFglR6D4y9ZzoNaMGj7ax` | Protected previews; release preview `dpl_9zRfwMvAvycn4tdi3XY2AZPn7BTw` |
| Neon project | `sparkling-shadow-45459849` | Free plan, 9/10 branches (one slot reserved for the recovery branch), 6-hour history |
| Neon production branch | `br-broad-night-ahm7260a`, endpoint `ep-icy-field-ahhobt3q` | Application role `brightline_app`; owner `neondb_owner` for migrations |
| Neon rehearsal branch | `br-dark-tooth-ahpa8qd6`, endpoint `ep-odd-term-ahbsrcyg` | Accounting migration and runtime role applied; used by the release preview |
| R2 photography bucket | `brightline-main` | Public `r2.dev`; never used for accounting |
| R2 accounting buckets | `brightline-accounting-private-prod`, `brightline-accounting-private-dev` | Tokens `brightline-accounting-prod` and `brightline-accounting-dev`, each limited to its bucket |
| `ACCOUNTANT_SESSION_SECRET` | `brightline` Production; `brightline-portal` release-branch Preview | Present (owner-provided) |
| `ACCOUNTING_R2_BUCKET`, `ACCOUNTING_R2_ACCESS_KEY_ID`, `ACCOUNTING_R2_SECRET_ACCESS_KEY` | `brightline` Production, `brightline-portal` Preview | Present as write-only secrets; `ACCOUNTING_R2_ENDPOINT` set for the release preview only |
| `BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS` | Not set anywhere deployed | Restricted mode |
| `CLAMDSCAN_PATH`, `CLAMD_CONFIG`, `CLAMSCAN_PATH`, `CLAMAV_DATABASE_DIR` | Local only | Not applicable on Vercel |

## 8. Gates and remaining item

Resolved since December 22: scoped R2 credentials (owner), Neon slot freed (owner deleted `preview/visual-prototype`), restricted mode approved (owner), runtime role in production, protected preview verified at `b0dfde1`, invitation and direct-provisioning gates, credential rotation, post-rotation health check.

Local dev R2 verification: passed December 23 (16/16) with the separate temporary token `brightline-accounting-local-verify`, pulled from the `brightline-portal` Development environment into a temporary directory that was deleted afterwards. The working Preview token was not rotated.

Open, mandatory:

1. ~~Owner authorization for the production migration and deployment.~~ Granted and executed December 23 (section 14).

Tracked separately: `Lead.studioLeadId` drift, 92 ESLint warnings, `npm audit` findings, historical migration replay order, accountant logout token invalidation (before enabling accountant access), `brightline-portal` production deployment (section 13).

## 9. Migration, deployment, and rollback plan

1. Close the items in section 8.
2. Create Neon recovery branch `pre-accounting/<date>` from `br-broad-night-ahm7260a`; record its ID.
3. Fingerprint production: migration count and checksum, row counts and checksums for invoices, clients, projects, payments, expenses.
4. `npx prisma migrate deploy` with the owner `DIRECT_URL`; then `npx prisma migrate status`.
5. `psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -v app_user=brightline_app -f scripts/db/runtime-role.sql` so `brightline_app` gets grants and `app_runtime` policies on the new accounting tables. Do not change its password or `DATABASE_URL`.
6. Compare the fingerprint. Existing rows must be unchanged.
7. Deploy once (Hobby budget): `vercel deploy --prod` from the release branch.
8. Smoke test: public pages, owner login, `/admin/accounting`, anonymous 401/307, `/api/media/public` refusing `accounting/`, one synthetic upload showing quarantine (restricted mode), then delete it.

Rollback:

- Application: promote `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG`. The migration is additive, so the previous build runs against the migrated schema. Do not promote deployments built before December 23: they carry the rotated, now-rejected database password.
- Database: only if the migration corrupted data, restore from the recovery branch. Reverting code does not reverse the migration.
- Runtime role: if `brightline_app` misbehaves, set Production `DATABASE_URL` to the owner pooled URL (new password) and redeploy.
- Storage: accounting objects live only in the private buckets; deleting them is never part of rollback.

## 10. Navigation

- Owner: `https://brightlinephotography.com/admin/login` → admin sidebar **Accounting & Compliance** → `/admin/accounting`. The center's top bar lists Overview, Businesses, Registrations, Accounts, Transactions, Invoices, Payments, Expenses, Receipts, Assets, Tax years, Compliance, Documents, Reports & exports, Accountant access, and Settings.
- Accountant: `https://brightlinephotography.com/accountant/login`, after accepting an invitation link `/accountant/invite/<token>`.
- Local development: `npm run dev`, then `http://localhost:3000/admin/accounting` (the e2e suite uses port 3317).

These URLs serve the accounting center only after the production release.

## 11. Database credential rotation (December 23)

The rehearsal branch owner password appeared in an agent tool output. Every Neon branch shared that `neondb_owner` password, so the production credential was treated as compromised.

| Step | Result |
| --- | --- |
| `brightline_app` created on production with `scripts/db/runtime-role.sql` | Reads all 98 application tables with counts identical to the owner; DDL denied |
| `brightline` Production `DATABASE_URL` → `brightline_app` (pooled), redeploy of `06e9c0e` | `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG`; public pages 200, 36 admin and Studio OS pages 200 |
| `neondb_owner` reset on production through the Neon API | Old password rejected (`password authentication failed`) |
| `neondb_owner` reset on all 8 other branches | Each has its own new password |
| Updated with new credentials | `brightline` Production `DIRECT_URL`, `DATABASE_URL_UNPOOLED`, Development and branch-scoped Preview variables; `brightline-portal` Production and Preview; GitHub Actions secrets `DATABASE_URL`, `DIRECT_URL`; local env files |
| `brightline-portal` Preview | Previously pointed at the live production database; now uses the rehearsal branch (`brightline_app` pooled, owner direct) |
| Not checkable | `mirotech-solutions`, `noros-campaign` (write-only values). If either used the old password it now fails to connect and needs a new value |

No passwords or connection strings were printed or committed.

## 12. Protected preview verification (December 23)

Release candidate preview `brightline-portal-8q5vdf7bn-hopper911s-projects.vercel.app` (`dpl_Dp7ZP9dWM3u7Tk6jFSTpeWxbXLbe`, commit `b0dfde1`), rehearsal database, dev bucket, no scanner, invitations unset. Installed Chrome plus HTTP requests with the automation bypass. 44 of 44 checks passed. Earlier runs on `e800984` (32/32) and `f3b4883` (42/44: one test-ordering defect in the script, one logout observation described in section 3) are superseded.

| Check | Result |
| --- | --- |
| Request without bypass | 302 to Vercel login |
| Public `/`, `/work`, `/galleries`, `/services`, `/about`, `/contact`, `/client`, `/admin/login`, `/accountant/login` | 200; top navigation brand text unchanged |
| Anonymous `/admin/accounting`, `/accountant` | 307 to login |
| Anonymous document download | 401 |
| `/api/media/public` with an `accounting/` key | 400 |
| Owner login, `/admin/accounting` and 15 sub-pages | 200, no error text |
| Owner direct accountant provisioning (`POST /api/admin/accountant-access`) | 403; no account created |
| Accountant invitation form | Replaced by the restricted-mode notice |
| Database sessions from the preview | `brightline_app` only (NOBYPASSRLS, no superuser, no CREATEROLE) |
| Owner upload of a synthetic PDF | Stored under `accounting/business-documents/` in the dev bucket, `QUARANTINED`, "Malware scanning is unavailable" |
| Owner download of the quarantined file | 409 |
| "Scan again" | Read the file back from R2; still quarantined. No manual release control |
| Accountant login (temporary synthetic account) | 200; wrong password 401; accountant API without session 401 |
| Accountant receipt upload URL | 403 |
| Accountant documents and receipts pages | Upload disabled; no file input; no "owner releases" wording |

Synthetic accountant and document records were deleted from the rehearsal branch afterwards, and the synthetic PDFs from the three runs were removed from the dev bucket (section 3).

Production checks: public pages 200, admin crawl 0 problems, 75 migrations, no accounting tables, sessions only as `brightline_app`, 0 accountant accounts. The production deployment `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG` was not changed.

## 13. Post-rotation health of dependent applications (December 23)

Every Vercel project in the team, the Neon organization (projects `brightline`, `brightline-studio-os-dev`, `damp-frog-09966647`), and local env files under `~/Desktop` and `~/Projects` were checked. The exposed credential was `neondb_owner` on Neon project `brightline` (`sparkling-shadow-45459849`).

| Application | Database | Evidence | Status |
| --- | --- | --- | --- |
| BRIGHTLINE Photography (`brightline`, `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG`) | Neon `brightline` production as `brightline_app` | Public pages 200; 36 admin and Studio OS pages 200; live sessions `brightline_app` | Healthy |
| MiroTech Solutions (`mirotech-solutions`) | Separate Neon endpoint `ep-gentle-surf-…` (us-east-2), different credential (not the exposed one) | `/journal` renders per request from the database and shows all 3 published posts; read-only `select 1` with the local credential succeeds | Healthy, not affected |
| Noros campaign (`noros-campaign`) | Own database; its `site_content` and `media` tables do not exist in the BRIGHTLINE database | `/api/media/<random uuid>` returns 404 after a database query that has no error handling | Healthy, not affected |
| `brightline` Prisma Postgres variables (`STORAGE_*`) | `db.prisma.io`, separate provider | Not part of the rotation | Not affected |
| `tripcircle`, `studio-os`, `mirotech-ops-intelligence`, `newtesty` | No database variables | Sites respond | Not affected |
| `brightline-portal` production (`dpl_HxxX4CSodWUHMmC5GfX5TnK5RjK6`, `main` at `c84b686`, March 18, 2026; the legacy portal subdomain on the `.co` domain) | Credential baked in at its March build | Public pages render, but `POST /api/client/validate` returns 500 on a plain token lookup; the current schema is a superset of what that build expects, so the failure is the connection, consistent with the rotated owner password | **Broken; owner decision needed** |
| GitHub Actions (`hopper911/brightline`) | Owner credential | Secrets updated during rotation | Updated |
| Local `~/Desktop/brightline/tools/.env` (gitignored) | Old exposed password | Updated to the rotated owner credential; backup kept in the private secrets folder | Fixed |

Options for `brightline-portal` production: redeploy it so it picks up the updated Production variables (it would rebuild the stale March `main` code), or retire the legacy portal subdomain on the `.co` domain. Neither was done without the owner's decision.

## 14. Production release (December 23, authorized by the owner)

| Step | Result |
| --- | --- |
| Recovery branch | `br-mute-wind-ahngu9fv` (`pre-accounting/20261223`), from production `br-broad-night-ahm7260a` at LSN `0/DB582418`, 16:01 UTC; no compute attached. Neon now 10/10 |
| Fingerprint before | 98 tables (row count and checksum over the existing columns) plus migration history: 75 migrations, 12 invoices, 3 Studio clients, 1 project, 1 gallery |
| `prisma migrate deploy` (owner `DIRECT_URL`) | Applied only `20261221190000_business_accounting_center`; `migrate status` up to date; 76 migrations |
| `scripts/db/runtime-role.sql` | Applied; 126 tables; every table except `_prisma_migrations` grants DML to `brightline_runtime`; 41 forced-RLS tables, each with an `app_runtime` policy; `brightline_app` has no elevated attributes; its password unchanged |
| Fingerprint after | All 98 existing tables and the migration history identical |
| Deployment | `dpl_2Tr8rVuKRRe8LzdzHjh7EKxu96Ts`, CLI deploy of a clean `git archive` of `692a14d` (release candidate `b0dfde1` plus documentation), READY; `brightlinephotography.com` and `www.brightlinephotography.com`, plus the legacy `.co` apex and www hosts, all point to it |
| Restricted mode | `BUSINESS_ACCOUNTING_ACCOUNTANT_INVITATIONS` and `CLAMSCAN_PATH` not set; 0 accountant accounts, 0 invitations, 0 legal entities |

Production smoke test (installed Chrome and HTTP, 23 checks, 22 passed; the remaining check was a faulty expectation, explained below):

- Public `/`, `/work`, `/galleries`, `/services`, `/about`, `/contact`, `/client`, `/admin/login`, `/accountant/login`: 200.
- Anonymous `/admin/accounting` and `/accountant`: 307 to login. Anonymous document download: 401. Accountant API without a session: 401. `/api/media/public` with an `accounting/` key: refused.
- Owner login; 36 operator and Studio OS pages plus `/admin/accounting` and 15 sub-pages: all 200, no error text.
- Invitation form replaced by the restricted-mode notice; `POST /api/admin/accountant-access`: 403.
- Synthetic 45-byte PDF uploaded to `brightline-accounting-private-prod`: `QUARANTINED`; download 409; "Scan again" read it back from R2 and it stayed quarantined; no manual release control.
- Database sessions under live traffic: `brightline_app` only.
- The header check expected the literal labels Work, Galleries, Services, About, Contact. The live header reads "BRIGHTLINE PHOTOGRAPHY About Work Commercial Advertising Contact Galleries Menu" and is byte-identical to the previous production deployment `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG`, so the release did not change public navigation.

The synthetic production document record and its audit entry were deleted (0 business documents remain). Its object `accounting/business-documents/quarantine/2026/12/66a9bdbe-cac3-4095-8761-3b544a52c98a-release-smoke.pdf` (45 bytes, quarantined, unreferenced) remains in the production bucket because the production accounting credential is write-only in Vercel; delete it from the Cloudflare dashboard.

Rollback: promote `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG` (the migration is additive; that build ran against the migrated schema shape it ignores). Restore data from `br-mute-wind-ahngu9fv` only if data were damaged. Keep the recovery branch until the release has been observed in production, then delete it to free the slot.
