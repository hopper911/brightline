# Migration runbook

## Migration

`prisma/migrations/20261221190000_business_accounting_center/migration.sql`

The migration creates 27 tables and their enums, adds nullable link columns to existing finance tables, adds session and revocation fields to `AccountantAccess`, and enables row-level security on the new tables. It contains no table drops, column drops, or data deletion. The only drop statement removes a policy with the same name before recreating it.

Historical migration files were left unchanged.

## Why a development bootstrap is needed

Replaying the full committed migration history on an empty database fails at `20260210190000_contracts_forms_studio`, because that migration references `StudioProject`, which the later migration `20260402210000_add_studio_project_cms` creates. This ordering problem predates the accounting feature.

`scripts/bootstrap-business-accounting-dev-db.mjs` creates a new local development database without replaying that history:

1. It refuses production endpoint IDs `ep-icy-field-ahhobt3q`, `ep-gentle-surf-axdeb8ho`, and branch `br-broad-night-ahm7260a`.
2. It refuses hosts other than localhost, database names that do not start with `brightline_business_accounting_`, and databases that already contain tables.
3. It calls `scripts/assert-db-target-safe.mjs --require-dev-marker`.
4. It creates the schema from `prisma/schema.prisma` at commit `06e9c0e`, which is the schema before the accounting migration.
5. It applies `20261221190000_business_accounting_center/migration.sql` in one transaction.
6. It records every migration directory in `_prisma_migrations` with the SHA-256 checksum of its `migration.sql`.
7. It runs `prisma migrate status` and compares the database with `prisma/schema.prisma`.

Usage for an empty local database:

```sh
createdb brightline_business_accounting_new
DATABASE_URL=postgresql://USER@localhost:5432/brightline_business_accounting_new \
DIRECT_URL=postgresql://USER@localhost:5432/brightline_business_accounting_new \
STUDIO_OS_DEV_ENDPOINT_ID=localhost \
node scripts/bootstrap-business-accounting-dev-db.mjs
```

Prisma reads `DIRECT_URL`. Set both `DATABASE_URL` and `DIRECT_URL` to the intended database.

The existing development database `brightline_business_accounting_dev` was initialized with `prisma db push` and has no `_prisma_migrations` table. The bootstrap refuses nonempty databases, so it does not modify that database.

## Existing database with migration history

A database that already has the earlier migrations recorded in `_prisma_migrations` applies the additive accounting migration with:

```sh
npx prisma migrate deploy
npx prisma migrate status
npx prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
```

Run these only against an approved target. Production application requires owner approval and a verified backup.

## Rehearsals on isolated local databases

### Fresh development database

Database: `brightline_business_accounting_bootstrap`.

- The bootstrap completed with exit code 0.
- `prisma migrate status` reported 75 migrations and “Database schema is up to date!”.
- `prisma migrate diff` reported “No difference detected.”
- A second run against the same nonempty database was refused with exit code 2.
- A production endpoint was refused with exit code 2.
- The local database name `studio_os` was refused with exit code 2.

Structure after bootstrap:

| Check | Result |
| --- | --- |
| New tables | 27 |
| Tables with row-level security enabled and forced | 27 |
| Indexes on the new tables | 99 |
| Foreign keys | 53 |
| Unique constraints and unique indexes | 36 |
| Primary keys | 27 |
| Legacy link columns | 16 |
| Accountant session columns | 3 |
| Enums in the database | 63 |
| Policy | `app_all` for the migration role on all 27 tables |

### Database before the accounting migration

Database: `brightline_business_accounting_upgrade`.

1. Created the baseline schema from commit `06e9c0e`.
2. Inserted a synthetic expense `upgrade-synthetic-expense` with amount 12.34 and a synthetic accountant account.
3. Applied the accounting migration. Exit code 0.
4. The expense remained at 12.34 and remained unassigned to a legal entity.
5. The accountant account remained active with session version 0.
6. `prisma migrate diff` exited 0 with no difference.
7. All 27 new tables were present.

## Row-level security

The migration creates policy `app_all` for `current_user`, the role that applies the migration. Locally that role is `kiril`, a superuser with `BYPASSRLS`.

Checks on the isolated bootstrap database used temporary roles `ba_rls_extra` and `ba_rls_app`, both `NOLOGIN NOSUPERUSER NOBYPASSRLS`:

| Caller | Result |
| --- | --- |
| Superuser `kiril` | Read 1 entity and 1 document |
| `ba_rls_extra`, with table grants and no applicable policy | Read 0 entities and 0 documents. Insert failed with “new row violates row-level security policy”. Update and delete affected 0 rows, and the document title stayed unchanged. |
| `ba_rls_app`, non-superuser, with test policy `rls_test_app` | Read 1 entity and 1 document, inserted a brand, and updated the entity |
| `ba_rls_extra` as non-superuser table owner, with forced row-level security and no policy | Read 0 entities |

Row-level security limits roles that have table access without an applicable policy. The application role needs a policy for its own role name.

Before production, confirm which database role applies the migration and which role the application uses. If they differ, the application role needs an equivalent policy, or it will read no rows from the new tables. Application authorization for owner, accountant, client, and anonymous requests is checked separately in the application tests and browser workflows.

## Production

The migration has not been applied to production. See `PRODUCTION-RELEASE-PLAN.md`.
