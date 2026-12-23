# Hardening report

Repository: `https://github.com/hopper911/brightline.git`
Branch: `feat/business-accounting-center`
Worktree: `/Users/kiril/Projects/worktrees/brightline-business-accounting`
Pushed checkpoint: `a20e4c8`, “Harden the accounting and compliance center for release review.”
Final completion changes after `a20e4c8` are uncommitted in the worktree. They were not pushed because release gates remain blocked.

Results below are from December 22, 2026.

## Original blockers

1. `npm ci` failed because `package-lock.json` did not match `package.json`.
2. `.vercelignore` excluded the accountant portal pages, APIs, components, libraries, and migration.
3. Baseline validation had 21 TypeScript errors, 1 ESLint error, 95 warnings, and 2 failing tests in `lib/r2-browser-prefixes.test.ts`.
4. The development database had no migration history, and replaying historical migrations from an empty database failed because of preexisting migration order.
5. Row-level security had been checked only as the superuser `kiril`.
6. Validated uploads became available immediately, without malware scanning or owner release.
7. Accountant authenticator login and browser workflows had not been fully verified.
8. New invitations allowed review notes by default.
9. Live R2 storage was unverified.

## Resolved during hardening and final completion

### Dependencies and deployment configuration

- `package-lock.json` matches `package.json`, and a clean `npm ci` succeeds.
- `.vercelignore` includes the accountant portal files required by the Accounting & Compliance Center.
- The production build includes owner accounting pages, accountant pages including `/accountant/packages`, invitation pages, accountant APIs, and business document and export downloads.

### Security and behavior fixes after `a20e4c8`

- Quarantined documents cannot be previewed or downloaded by the owner or an accountant, including through the legacy key download route. The owner document list no longer links downloads for quarantined files.
- Accountant uploads of business documents are disabled while malware scanning is unavailable. The accountant documents page shows that restriction.
- Authenticator codes are accepted once. The accepted time step is recorded in the accountant audit log, and a database row lock prevents concurrent reuse. Enrollment, login, and disabling multi-factor authentication use this check.
- A TypeScript error in accountant receipt finalization was fixed.
- Accountant registrations failed to load when the invitation restricted access by brand, because the scope filter compared the required `legalEntityId` with null. Registration queries now omit that null comparison.
- The accountant transactions page and transaction CSV export omitted records from the accounting transaction register, including imported historical transactions. Those records now appear with their category and a note when a linked record is excluded from totals.
- The accountant dashboard now lists the legal entities and brands assigned to the accountant. The overdue card no longer displays the internal label `StudioInvoiceStatus.OVERDUE`.

### Browser workflows

The browser suite passed all 26 tests: 13 owner steps, 11 accountant steps using an accountant session, and 2 anonymous and client-session checks. Details are in `TEST-RESULTS.md`.

### Migration rehearsal from production

A read-only dump of the production database was restored into a temporary local PostgreSQL 17 database. The accounting migration applied successfully, existing invoice and client records were unchanged, earlier migration history was unchanged, and repeated migration checks reported the database up to date. The temporary copy was deleted afterward. Details are in `MIGRATION-RUNBOOK.md`.

## Unresolved blockers

- (Superseded December 23 by `RELEASE-READINESS.md`: dedicated private accounting buckets.) Live Cloudflare R2 verification is unresolved. Development has no R2 configuration. Preview and production both use the production bucket `brightline-main`, which also has a public `r2.dev` address. No dedicated private development or preview bucket was available, and synthetic files were not uploaded to production storage.
- (Superseded December 23: ClamAV scanning added and manual release removed; see `RELEASE-READINESS.md`.) Malware scanning was unavailable. Quarantined files stayed inaccessible until the owner released them manually. Manual release is not malware scanning. Operating in this restricted mode requires explicit owner approval.
- Production Vercel configuration does not include `ACCOUNTANT_SESSION_SECRET`. Accountant sessions and authenticator enrollment require it.
- The production application connects as `neondb_owner`, which has `BYPASSRLS`. Row-level security does not restrict that role, so application authorization is the control that separates owner, accountant, client, and anonymous access.
- The production release target branch is ambiguous. GitHub `main` at `c84b686` has 133 merge conflicts with the feature branch. `studio-os-cms-production-20260425` at `fe9b495` merges without conflicts.
- The previous preview deployment for this branch was created in the Vercel project `brightline-portal`. Production runs in the Vercel project `brightline`.
- Owner approval for production release has not been given.
- Historical migration replay from an empty database remains blocked by preexisting migration order. Development databases use the bootstrap script.

## Recommendation

**NO-GO for production release.**
