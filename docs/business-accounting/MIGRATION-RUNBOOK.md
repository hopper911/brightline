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

## Rehearsal on a local copy of production

On December 22, 2026, the production database was copied with a read-only `pg_dump` into a temporary local PostgreSQL 17 database named `brightline_business_accounting_prod_rehearsal`. Production was not modified.

Production source: Neon project `sparkling-shadow-45459849` (`brightline`), branch `br-broad-night-ahm7260a` (`production`), endpoint `ep-icy-field-ahhobt3q`, database `neondb`.

| Check | Before migration | After migration |
| --- | --- | --- |
| Applied migrations | 75, latest `20261216280000_studio_os_day11_reliability` | 76, latest `20261221190000_business_accounting_center` |
| Public tables | 99 | 126 |
| `StudioInvoice` | 12 | 12, checksum unchanged |
| `StudioClient` | 3 | 3, checksum unchanged |
| `StudioProject` | 1 | 1 |
| `StudioPayment`, `StudioExpense`, `AccountantAccess` | 0 | 0 |
| Checksum of earlier migration history | `3542cc495d6be1bb4d9449374cd64dbb` | `3542cc495d6be1bb4d9449374cd64dbb` |
| Invoices assigned to a legal entity | | 0 |
| New accounting records | | 0 entities, 0 transactions, 0 brands |

- `prisma migrate deploy` applied only `20261221190000_business_accounting_center`.
- A second `prisma migrate deploy` reported no pending migrations.
- Two `prisma migrate status` checks reported “Database schema is up to date!”.
- 17 accounting tables were present, with 22 foreign keys on the checked accounting tables.
- The migration contains no `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or `DELETE FROM` statements.
- `prisma migrate diff` against `prisma/schema.prisma` reported differences in existing tables unrelated to accounting, including `MediaAsset` columns, `Lead.studioLeadId`, `StudioActivityLog` foreign keys, and index names on delivery package items. These differences exist between the production database and the current schema independently of the accounting migration. `prisma migrate deploy` applies migration files and does not apply these differences.
- A temporary non-superuser role without `BYPASSRLS` and with table grants read 0 rows from `LegalEntity` and `BusinessDocument`, and read 12 rows from `StudioInvoice`. The policy `app_all` on the new tables applies to the role that ran the migration.

The temporary copy was deleted after the rehearsal.

The production application connects as `neondb_owner`, which has `BYPASSRLS`, so it can read the new tables. Row-level security does not restrict that role.

## Temporary development resources

The local databases `brightline_business_accounting_bootstrap` and `brightline_business_accounting_upgrade`, and the local roles `ba_rls_extra` and `ba_rls_app`, remain on the local PostgreSQL server. Both roles are `NOLOGIN`, non-superuser, and without `BYPASSRLS`. They were kept as rehearsal evidence and are not used by any running environment.

## Rehearsal on an isolated Neon branch (December 23, 2026)

A new branch could not be created: the Neon project is at its 10-branch limit. The existing rehearsal branch `br-dark-tooth-ahpa8qd6` (`rehearse/studio-os-migrate`, a December 17 copy of production, endpoint `ep-odd-term-ahbsrcyg`) was used. Production was only read.

| Check | Before | After |
| --- | --- | --- |
| Finished migrations | 75 | 76 |
| Public tables | 99 | 126 |
| `StudioInvoice` | 12 | 12, none assigned to an entity |
| `StudioClient` | 3 | 3, row checksum identical to current production |
| `StudioProject`, `StudioPayment`, `StudioExpense` | 2, 1, 0 | unchanged |

- `prisma migrate deploy` applied only `20261221190000_business_accounting_center`. A second run found nothing pending, and `migrate status` reported the schema up to date.
- `prisma migrate status` lists `20260828210000_drop_lead_studio_lead_bridge` as applied in the database but missing locally. Production has the same entry. The migration was added in `1a75ef7` and reverted in `4502403`; production lacks `Lead.studioLeadId`, which the schema still declares. This drift predates the release and does not stop `migrate deploy`.
- Accounting tables have row-level security enabled and forced.

## Least-privilege runtime role

`scripts/db/runtime-role.sql` separates runtime from migration privileges. Run it as the owner after each migration:

```sh
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -v app_user=brightline_app -f scripts/db/runtime-role.sql
```

Then set the login password in Neon and point the pooled runtime `DATABASE_URL` at that user. `DIRECT_URL` stays on the owner role for `prisma migrate deploy`.

Verification on `br-dark-tooth-ahpa8qd6`:

| Check | Result |
| --- | --- |
| Script run twice | Succeeded both times; 41 `app_runtime` policies |
| Script with the owner as `app_user` | Refused |
| `brightline_app` attributes | Login, no superuser, no `BYPASSRLS`, no `CREATEDB`, no `CREATEROLE` |
| Prisma through the pooler | Read Studio OS and accounting tables; created and updated a synthetic entity inside a rolled-back transaction |
| `CREATE TABLE`, `ALTER TABLE` | Denied |
| `_prisma_migrations` | Denied |
| `anonymous`, `authenticated` | No access to accounting tables |

Local verification as `brightline_app_local`: 48 accounting integration tests and 26 Playwright workflows passed; a role with table grants but no policy read 0 rows and could not insert.

The rehearsal branch keeps the accounting tables and the roles `brightline_runtime` and `brightline_app`. The `brightline_app` password exists only in a temporary local file that was deleted after testing; reset it in Neon before reuse.

## Production

The migration has not been applied to production. See `RELEASE-READINESS.md` section 9.
