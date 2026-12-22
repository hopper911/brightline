# Hardening report

Branch: `feat/business-accounting-center`
Worktree: `/Users/kiril/Projects/worktrees/brightline-business-accounting`
Checkpoint: local commit `1344080`, “Add the Studio OS business, accounting, and compliance center.”, parent `06e9c0e`. It was not pushed.
Hardening changes after the checkpoint are uncommitted.

## Original blockers

1. `npm ci` failed because `package-lock.json` did not match `package.json`.
2. `.vercelignore` excluded the accountant portal pages, APIs, components, libraries, and migration. The owner invoices page imports `@/lib/accountant/invoice-status`.
3. Baseline validation had 21 TypeScript errors, 1 ESLint error, 95 warnings, and 2 failing tests in `lib/r2-browser-prefixes.test.ts`.
4. The development database had no migration history, and replaying historical migrations from an empty database failed because of preexisting migration order.
5. Row-level security had been checked only as the superuser `kiril`.
6. Validated uploads became available immediately, without malware scanning or owner release.
7. Accountant authenticator login and browser workflows had not been fully verified.
8. New invitations allowed review notes by default.
9. Live R2 storage was unverified.

## Resolved blockers

### Existing work and database target

- The accounting implementation was preserved in checkpoint `1344080`.
- `DATABASE_URL` and `DIRECT_URL` point to local `brightline_business_accounting_dev`.
- The guard reports a non-production target and blocks `ep-icy-field-ahhobt3q` and `ep-gentle-surf-axdeb8ho`.
- `.env.development.local` and `.business-accounting-storage/` are ignored by Git.
- The separate worktree `/Users/kiril/Projects/worktrees/brightline-typecheck` has the same status and diff before and after this work.

### Dependencies

`package.json` is unchanged. `package-lock.json` was regenerated with `npm install --package-lock-only --ignore-scripts`.

| Package | Before | After |
| --- | --- | --- |
| Root `sharp` requirement in lockfile | `^0.35.4` | `0.35.6` |
| `sharp` | 0.35.4 | 0.35.6 |
| `@img/sharp-*` platform packages | 0.35.4 | 0.35.6 |
| `@img/sharp-libvips-*` | 1.3.3 | 1.3.5 |
| `@img/sharp-wasm32` | Missing at top level | 0.35.6 |
| `semver` | 7.8.5 | 7.8.6 |

The lockfile keeps Next.js 16.3.3 and Zod 3.25.76. Dependency upgrades from the typecheck worktree were not copied. `npm ci` succeeds from a clean installation.

### Deployment configuration

`.vercelignore` no longer excludes `app/accountant`, `app/api/accountant`, `app/api/admin/accountant-access`, `components/accountant`, `lib/accountant`, and `prisma/migrations/20260609120000_accountant_portal`. Exclusions for local files and unrelated contract, form, and documentation paths remain. A local copy with the ignore rules applied built successfully and included the required accounting and accountant routes.

### Validation failures

- Multipart completion buffers are typed as `Buffer` in four routes.
- `SharedJournalArticleView.tsx` uses `[\s\S]` instead of the `s` flag.
- Blog publish fixtures include `kind`.
- `lib/modules/assets/process.ts` imports the Sharp metadata type.
- The unsupported `sections` property was removed from the bulk import service.
- Impossible lifecycle comparisons were removed from the completion queue, and verification fields were added.
- The gallery detail page uses `next/link` for `/client`.
- The R2 prefix expectations include `_trash/`, the trash quarantine prefix defined in `lib/r2-vaults-shared.ts` and covered by `lib/r2-vaults.test.ts`.
- An unused lint directive was removed from the accountant export link, and accountant logout uses the Next.js router.

Ten of these baseline source files match the uncommitted fixes in the typecheck worktree. The prefix test differs only by the explanatory comment. Zod 4 changes and dependency upgrades from that worktree were left out.

TypeScript has 0 errors. ESLint has 0 errors and 93 warnings. The full Vitest suite passed: 822 tests passed and 5 skipped.

### Migrations and row-level security

`scripts/bootstrap-business-accounting-dev-db.mjs` creates a reproducible local development database. Fresh bootstrap and upgrade rehearsals matched the Prisma schema. Row-level security was checked with non-superuser roles. Details are in `MIGRATION-RUNBOOK.md`.

### Document security

Validated uploads remain quarantined until the owner releases them. Accountant downloads and export packages exclude unreleased files. Direct accountant receipt uploads are disabled because those records cannot be quarantined. Details are in `SECURITY-VALIDATION.md`.

### Accountant authentication and permissions

Invitation and authenticator lifecycle tests pass. New invitations disable review-note permission. Review-note and depreciation review writes require that permission. Restarting authenticator setup while it is enabled is refused.

### Financial integrity

Tests cover exact decimals, duplicate detection, reconciliation, refunds, transfers, owner contributions and distributions, pre-formation transactions, brand and entity separation, missing entity assignments, period boundaries, export totals, and CSV formula protection. Historical transactions remain unassigned after a later legal entity is created. No tax calculations or deduction decisions were added.

### Browser workflows

The owner browser workflow passed all 13 requested steps. The accountant browser workflow passed invitation acceptance, authenticator setup, and authenticator login. The remaining accountant browser steps did not complete because repeated login attempts reached the login rate limit. Details are in `TEST-RESULTS.md`.

## Unresolved blockers

- The accountant browser workflow is incomplete after authenticator login.

- Live Cloudflare R2 verification is unresolved. No dedicated development R2 configuration was available, and production credentials and buckets were not used.
- Malware scanning is unavailable. Quarantine with owner release controls business documents, and direct accountant receipt uploads are restricted.
- The production application database role must be confirmed against the row-level security policy.
- Owner approval for production release has not been given.
- Historical migration replay from an empty database remains blocked by preexisting migration order. Development databases use the bootstrap script.

## Recommendation

**NO-GO for production release.** Live R2 storage is unverified, production configuration and role checks remain, and owner approval is outstanding. The release candidate can be reviewed locally.
