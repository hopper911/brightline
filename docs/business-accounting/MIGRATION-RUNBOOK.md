# Migration runbook

## Migration

`prisma/migrations/20261221190000_business_accounting_center/migration.sql`

The migration creates 27 tables and their enums, adds nullable link columns to existing finance tables, adds session and revocation fields to `AccountantAccess`, and enables row-level security on the new tables. It contains no table drops, column drops, or data deletion. The only drop statement removes a policy with the same name before recreating it.

## Development database

- Database: `brightline_business_accounting_dev` on `localhost:5432`.
- Configuration: ignored `.env.development.local`, with `STUDIO_OS_DEV_ENDPOINT_ID=localhost`.
- Guard: `node scripts/assert-db-target-safe.mjs --require-dev-marker` reports a non-production target.

Replaying the full committed migration history on an empty database fails at `20260210190000_contracts_forms_studio` because that migration references `StudioProject`, which is created by the later migration `20260402210000_add_studio_project_cms`. This ordering problem predates this feature. The development database was initialized from the committed schema at `06e9c0e` with `prisma db push`, and the new migration was then applied with `psql`.

## Rehearsal performed

1. Created a separate local database, `brightline_business_accounting_rehearsal`.
2. Applied the schema from commit `06e9c0e` with `prisma db push`.
3. Applied `20261221190000_business_accounting_center/migration.sql` in a single transaction. Exit code 0.
4. Compared the result with `prisma/schema.prisma` using `prisma migrate diff --exit-code`. Exit code 0, no difference.
5. Confirmed row-level security is enabled on 27 tables.
6. Removed the rehearsal database.

The development database also matches `prisma/schema.prisma` with no drift.

Prisma loads `DIRECT_URL` from environment files. When running Prisma against a specific database, set both `DATABASE_URL` and `DIRECT_URL` to that database.

## Production

The migration has not been applied to production. Before any production application:

1. Obtain owner approval.
2. Take a production backup and confirm it can be restored.
3. Confirm the deployment method includes the accountant portal. `.vercelignore` excludes `app/accountant`, `app/api/accountant`, `lib/accountant`, and the accountant migration from CLI uploads.
4. Confirm `ACCOUNTANT_SESSION_SECRET` is configured, because authenticator secrets are encrypted with a key derived from it.
5. Apply the migration with `prisma migrate deploy` against the approved target.
6. Run `prisma migrate diff` to confirm there is no drift.
7. Load demonstration brands only if the owner wants them in production.
