# Discovery: Business, Accounting & Compliance Center

## Repository and branch

- Repository: Bright Line, `https://github.com/hopper911/brightline.git`
- Working directory: `/Users/kiril/Projects/worktrees/brightline-business-accounting`
- Branch: `feat/business-accounting-center`, created from commit `06e9c0e` (`Link Bright Line admin to MiroTech Editorial OS.`)
- The earlier worktree `/Users/kiril/Projects/worktrees/brightline-typecheck` contains uncommitted security and dependency changes. Those changes were left in place and are not part of this branch.
- `/Users/kiril/Desktop/brightline/brightline` is a copy without Git metadata.
- The MiroTech repository has no accountant portal.

## Current architecture

- Next.js App Router, React 19, TypeScript, Tailwind CSS.
- Prisma 5.22 with PostgreSQL.
- Cloudflare R2 through `lib/storage-r2.ts`.
- Owner access uses the signed `admin_access` cookie checked by `lib/admin-auth.ts`.
- Admin pages live under `app/admin/(dashboard)`, whose layout redirects unauthenticated visitors to `/admin/login`.
- Accountant access uses individual `AccountantAccess` accounts and the signed `accountant_session` JWT.
- Tests use Vitest; browser tests use Playwright.
- The committed `package.json` and `package-lock.json` disagree on `sharp` versions, so `npm ci` fails on this commit. Dependencies for local verification were installed with `npm install --no-package-lock`, leaving both files unchanged.

## Existing finance capabilities

- Accountant portal at `/accountant`: dashboard, invoices, invoice detail and PDF, payments, transactions, expenses, receipts, reports, documents, settings, and login.
- Accountant APIs under `/api/accountant/*` for those records, CSV exports, receipt uploads, notes, and downloads.
- `AccountantAccess` stores email, password hash, active flag, expiration, last login, and an unused `totpSecret`.
- `AccountantPermission` stores feature flags such as viewing invoices, uploading receipts, exporting reports, and editing expenses.
- `AccountantAuditLog` records accountant and owner actions.
- `POST /api/admin/accountant-access` creates an accountant or resets its password. There is no invitation workflow or management screen.
- Finance models: `StudioInvoice`, `StudioInvoiceLineItem`, `StudioPayment`, `StudioExpense`, `AccountingLedgerAdjustment`, `AccountingReceipt`, `AccountingDocument`, and `AccountingNote`. Money is stored as `Decimal(10, 2)`.
- `lib/accountant/ledger.ts` combines payments, expenses, and ledger adjustments into one transaction list.
- Owner finance pages: `/studio/finance`, `/studio/invoices`, and the metrics dashboard `/admin/business`.
- Accounting files use private keys under `accounting/receipts/` and `accounting/documents/`. Downloads redirect to presigned URLs valid for 120 seconds.
- `lib/zip/r2KeysZipResponse.ts` streams ZIP archives with the installed `archiver` package.
- Admin navigation is configured in `lib/admin-nav.ts`. It links Finance to `/studio/finance` and Business to `/admin/business`. It has no link to the accountant portal.

## Missing capabilities

- Legal entities, brands, ownership, registered agents, addresses, and tax profiles.
- Formation checklist and registration records with status history.
- Financial accounts, imported historical transactions, configurable expense categories, and an equipment register.
- A business document vault with categories, versions, restricted personal tax documents, and access history.
- Tax-year workspaces and a compliance calendar.
- Entity-scoped accountant access, invitations, session revocation, and multi-factor authentication.
- Accountant review requests.
- Accountant handoff packages with a manifest and ZIP archive.
- Entity and brand attribution on existing invoices, payments, expenses, adjustments, receipts, and accounting documents.

## Security considerations

- Accountant permissions do not restrict records by entity or brand.
- `/api/accountant/download` accepts any key under the two accounting prefixes. It does not check that the key belongs to a record the caller may access.
- Receipt finalization records the MIME type and size supplied by the client without inspecting the stored file.
- `lib/accountant/csv.ts` quotes CSV fields but leaves values beginning with `=`, `+`, `-`, or `@` unchanged.
- The `totpSecret` column is unused.
- Accountant JWT verification checks the signature and expiration. Revocation depends on `isActive`, which server code checks after reading the account.
- `.vercelignore` excludes `app/accountant`, `app/api/accountant`, `lib/accountant`, `components/accountant`, `app/api/admin/accountant-access`, and `prisma/migrations/20260609120000_accountant_portal` from CLI uploads. These files are tracked in Git, so whether production includes them depends on how production is deployed. This work does not change deployment configuration.
- `scripts/assert-db-target-safe.mjs` blocked production endpoint `ep-icy-field-ahhobt3q` but did not block `ep-gentle-surf-axdeb8ho`.
- Replaying the committed migration history on an empty local database fails at `20260210190000_contracts_forms_studio`, because that migration alters `StudioProject`, which a later migration (`20260402210000_add_studio_project_cms`) creates.

## Reusable models and components

- Accountant authentication, permission checks, and audit logging in `lib/accountant/auth.ts`.
- Existing finance models and the unified ledger.
- Private R2 upload, download, and signed URL helpers.
- ZIP streaming.
- Accountant navigation and page layout.
- Admin dashboard layout and navigation configuration.
- Rate limiting in `lib/permissions/rate-limit.ts`.
- Row-level security pattern in `prisma/migrations/20260908180000_sensitive_table_rls`.

## Development database

- Isolated database: local PostgreSQL database `brightline_business_accounting_dev` on `localhost:5432`.
- Connection settings are stored in the ignored file `.env.development.local`.
- Because the historical migration chain cannot replay from an empty database, the isolated database was initialized from the committed schema at `06e9c0e` with `prisma db push`. The new additive migration was then applied with `psql`.
- Only synthetic demonstration data is used.

## Proposed migration strategy

- One additive migration, `20261221190000_business_accounting_center`, creates new enums, tables, indexes, and foreign keys.
- Existing finance tables receive nullable `legalEntityId`, `businessBrandId`, and, where relevant, `ownershipContext` columns. Existing rows remain unassigned.
- New sensitive tables enable and force row-level security using the existing policy pattern.
- No production migration is run without owner approval.

## Implementation boundaries

- No production migrations, deployments, merges, government filings, tax submissions, payments, or external accountant invitations.
- No live bank integrations, external notification services, automatic tax calculations, or depreciation calculations.
- Malware scanning is not available in this project. Uploads are held in quarantine until file validation passes.
- No registration numbers, EINs, formation dates, or financial records are invented. Demonstration brands start with legal structure undecided and formation status Proposed.
