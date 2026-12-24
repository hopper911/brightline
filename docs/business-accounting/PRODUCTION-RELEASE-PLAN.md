# Production release plan

This plan has not been executed. No production migration, deployment, merge into the production branch, credential change, or real accountant invitation was performed.

Current decision: **NO-GO**. The full readiness report, blockers, inventory, branch recommendation, and rollback plan are in `RELEASE-READINESS.md`.

## Production preflight, December 22, 2026

| Target | Verified value |
| --- | --- |
| Production website | `https://brightlinephotography.com`, HTTP 200. `/work`, `/galleries`, `/services`, `/about`, `/contact` returned 200 |
| Vercel project | `hopper911s-projects/brightline`, project ID `prj_0enO0mw7g3Sec9vniRQ0POVajPQU` |
| Current production deployment | `dpl_4wXDvjUmxnibw35NAYenSKf3zqSs`, CLI deployment of `feat/editorial-os-brightline-links` at `06e9c0e` |
| Domains | `brightlinephotography.com` plus the legacy redirect domain and `www` variants |
| Neon project | `sparkling-shadow-45459849`, name `brightline`, free plan at its 10-branch limit |
| Neon branch | `br-broad-night-ahm7260a`, name `production`, endpoint `ep-icy-field-ahhobt3q` |
| Database role | `neondb_owner`, not superuser, with `BYPASSRLS` |
| Migration state | 75 finished migrations, latest `20261216280000_studio_os_day11_reliability`; includes `20260828210000_drop_lead_studio_lead_bridge`, which is absent from the repository |
| Record counts | `StudioInvoice` 12, `StudioClient` 3, `StudioProject` 1, `StudioPayment` 0, `StudioExpense` 0, `AccountantAccess` 0 |
| Photography storage | `brightline-main`, public `r2.dev` address; not used for accounting |
| Accounting storage | `brightline-accounting-private-prod` and `-dev`, created by the owner; scoped credentials not yet configured |
| `ACCOUNTANT_SESSION_SECRET` | Present in Vercel Production |

## Required environment variables

Names only. Set values through the Vercel dashboard or CLI. Never commit or print values.

| Variable | Purpose | Production | Preview |
| --- | --- | --- | --- |
| `DATABASE_URL` | Runtime connection (pooled). Target: least-privilege runtime role | Present (owner role) | Present |
| `DIRECT_URL` | Migration connection (owner role) | Present | Present |
| `ACCOUNTANT_SESSION_SECRET` | Accountant sessions and authenticator secret encryption | Present | Set for preview testing |
| `ACCOUNTING_R2_BUCKET` | `brightline-accounting-private-prod` / `-dev` | Missing | Missing |
| `ACCOUNTING_R2_ACCESS_KEY_ID`, `ACCOUNTING_R2_SECRET_ACCESS_KEY` | Token scoped to that bucket only | Missing | Missing |
| `ACCOUNTING_R2_ENDPOINT` | Optional; defaults to `R2_ENDPOINT` | Optional | Optional |
| `ACCOUNTING_R2_PUBLIC_URL` | Must never be set | Unset | Unset |

`BUSINESS_ACCOUNTING_LOCAL_STORAGE` must be unset outside local development. Changing `ACCOUNTANT_SESSION_SECRET` invalidates accountant sessions and stored authenticator secrets.

## Sequence

See `RELEASE-READINESS.md` section 9 for the step-by-step migration, deployment, smoke test, and rollback procedure, and `MIGRATION-RUNBOOK.md` for rehearsal evidence.

## Feature activation after release

1. Restricted mode: uploads stay quarantined and inaccessible because Vercel cannot run ClamAV. Accountant uploads stay disabled.
2. Do not create real accountant invitations until the owner decides to.
3. Load demonstration brands only if the owner wants them. Never seed fictitious financial, registration, or filing data.

## Rollback conditions

- The migration fails or changes existing rows.
- The application cannot read the new tables.
- Any document is downloadable without authorization or reachable publicly.
- Accountant scope allows access to another entity.
- Existing client, finance, gallery, or public website workflows fail.

Rollback: promote `dpl_4wXDvjUmxnibw35NAYenSKf3zqSs`; restore the database from the recovery branch only if the migration damaged data.
