# Production release plan

This plan has not been executed. No production migration, deployment, push, merge, external service activation, or real accountant invitation was performed.

Production release requires owner approval.

## Required environment variables

Record names only. Set values in the production environment through the hosting dashboard.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Application database connection |
| `DIRECT_URL` | Direct database connection used by Prisma migrations |
| `ACCOUNTANT_SESSION_SECRET` | Signs accountant sessions and derives the key that encrypts authenticator secrets |
| `ADMIN_SESSION_SECRET` | Signs the owner admin session |
| `NEXTAUTH_SECRET` | Authentication secret used by the application |
| `ADMIN_ACCESS_CODE` | Owner sign-in code |
| `R2_ENDPOINT` | Cloudflare R2 endpoint |
| `R2_REGION` | R2 region, normally `auto` |
| `R2_ACCESS_KEY_ID` | R2 access key |
| `R2_SECRET_ACCESS_KEY` | R2 secret |
| `R2_BUCKET` | Bucket that stores business documents and export packages |

These names come from `lib/r2-vaults.ts`, which `lib/storage-r2.ts` uses. `BUSINESS_ACCOUNTING_LOCAL_STORAGE` must be unset in production. Local storage is ignored when `NODE_ENV` or `VERCEL_ENV` is production.

Changing `ACCOUNTANT_SESSION_SECRET` invalidates existing accountant sessions and makes stored authenticator secrets unreadable, so accountants would need to enroll again.

## Migration prerequisites

1. Obtain owner approval for the production migration.
2. Take a production backup and confirm that a restore succeeds on an isolated copy.
3. Confirm the production `_prisma_migrations` history includes the migrations that precede `20261221190000_business_accounting_center`.
4. Confirm the role that will apply the migration and the role used by the application. The row-level security policy `app_all` is granted to the role that applies the migration. If the application uses another role, grant that role an equivalent policy before enabling the feature.
5. Review the migration file. It is additive and contains no destructive statements.
6. Apply it with `npx prisma migrate deploy`.
7. Run `npx prisma migrate status` and `npx prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel prisma/schema.prisma --exit-code`.

## Backup and recovery

- Back up the database before the migration.
- Record the backup identifier and restore procedure.
- Business documents and export packages live in private object storage. Include those objects in the recovery plan.
- If the migration fails, stop deployment and restore from the backup if any partial change remains. The migration runs as one transaction when applied with the migration tool.

## Private R2 configuration

- Use a private bucket. Public access must be disabled.
- Business documents use `accounting/business-documents/`, including `quarantine/`, `documents/`, and `imports/`.
- Export packages use `accounting/exports/`.
- Downloads go through authorized application routes. Signed URLs expire after 120 seconds.
- Live R2 behavior was not verified during hardening because the development environment had no R2 configuration. Verify upload, download, and public inaccessibility with synthetic files in a dedicated private development bucket before release.

## Accountant authentication configuration

- Configure `ACCOUNTANT_SESSION_SECRET`.
- New invitations grant read-only permissions. `canAddAccountingNotes`, `canUploadReceipts`, and category editing are off by default.
- Invite an accountant only after the owner decides to do so. Invitations are single use and expire.
- The accountant enables authenticator access on `/accountant/settings`.
- Accountant sessions last 8 hours and end when access is revoked or sessions are ended.

## Deployment artifact verification

`.vercelignore` includes the accountant portal pages, APIs, components, libraries, and accountant migration. It still excludes local environment files, local storage, and unrelated contract, form, and documentation paths.

Before deployment, build from a copy that applies the ignore rules and confirm that these routes appear in the build output:

- `/admin/accounting` and its pages
- `/accountant`, `/accountant/login`, and `/accountant/invite/[token]`
- `/api/accountant/*`, including business document downloads and business exports
- `/api/admin/accounting/*`
- `/api/admin/accountant-access`

Install dependencies with `npm ci`. The lockfile matches `package.json`.

The project declares Node `24.x`.

## Feature activation

1. Deploy the application after the migration succeeds.
2. Load demonstration brands only if the owner wants them.
3. Keep accountant uploads restricted. New accountant permissions do not allow uploads.
4. Review quarantined documents before releasing them.
5. Create a real accountant invitation only with owner approval.

## Production smoke tests

Use synthetic records and remove them afterward.

- Owner signs in and opens `/admin/accounting`.
- Owner creates a proposed business and uploads a synthetic document. The document stays quarantined until released.
- Anonymous requests to owner and accountant pages redirect to login.
- Anonymous requests to document and export downloads return 401.
- A stored document path cannot be fetched directly.
- An accountant with a synthetic invitation signs in with an authenticator code and sees only granted records.
- Revoking that accountant ends access.

## Rollback conditions

Roll back if any of these occur:

- The migration fails or schema drift appears.
- The application cannot read the new tables because of row-level security.
- Documents can be downloaded without authorization or fetched publicly.
- Accountant scope allows access to another entity.
- Existing client, finance, or gallery workflows fail.
- Required secrets are missing.

Rollback steps: restore the previous deployment, and restore the database backup if the migration must be reversed. Keep uploaded documents until the owner decides how to handle them.

## Residual risks

- Malware scanning is unavailable. Validated uploads remain quarantined until the owner releases them. Owner review is the release control.
- Live private R2 storage was not verified.
- The production application role and row-level security policy must be confirmed.
- Historical migration replay from an empty database remains blocked by the preexisting migration order. New development databases use the bootstrap script.
- `npm audit` reports existing dependency vulnerabilities. Dependency upgrades were outside this hardening.
- 93 ESLint warnings remain in unrelated files.
- Owner approval has not been given.
