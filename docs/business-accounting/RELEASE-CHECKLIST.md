# Release checklist

Production release requires owner approval. No production migration, deployment, merge, filing, or external accountant invitation was performed.

## Completed in development

- [x] Feature branch `feat/business-accounting-center`, with local checkpoint commit `1344080`.
- [x] Isolated local database `brightline_business_accounting_dev`.
- [x] Production endpoints `ep-icy-field-ahhobt3q` and `ep-gentle-surf-axdeb8ho` blocked by the database guard.
- [x] `package-lock.json` matches `package.json`, and `npm ci` succeeds from a clean installation.
- [x] `.vercelignore` includes accountant portal files required by the Accounting & Compliance Center.
- [x] Deployment artifact built locally with the required accounting and accountant routes.
- [x] TypeScript: 0 errors.
- [x] ESLint: 0 errors.
- [x] Full Vitest suite passed, including the R2 prefix tests.
- [x] Development bootstrap and upgrade rehearsals matched the Prisma schema.
- [x] Row-level security checked with non-superuser roles.
- [x] Quarantine and owner release for uploaded business documents.
- [x] Direct accountant receipt uploads restricted.
- [x] Invitation, authenticator, session, and scope tests passed.
- [x] Financial integrity tests passed.
- [ ] Playwright owner and accountant workflows passed. Last run: 16 passed, 1 failed because of the accountant login rate limit, and 5 did not run.

## Required before production

- [ ] Owner approval for production migration and deployment.
- [ ] Production backup and restore check.
- [ ] Confirm `ACCOUNTANT_SESSION_SECRET` and the other required environment variables are set in production.
- [ ] Confirm the production application database role has access under row-level security.
- [ ] Verify business document storage against a dedicated private development R2 bucket.
- [ ] Decide whether malware scanning will be added. Until then, owner release from quarantine remains required, and direct accountant receipt uploads stay disabled.
- [ ] Verify deployment artifacts include the accountant portal.
- [ ] Decide whether to load demonstration brands in production.
- [ ] Review and commit the hardening changes if the owner wants them committed.

## Feature classification

| Feature | Classification |
| --- | --- |
| Business profiles and brands | VERIFIED WORKING |
| Formation checklist and registrations | VERIFIED WORKING |
| Accounting dashboard and summaries | VERIFIED WORKING |
| Financial accounts, transactions, categories, assets | VERIFIED WORKING |
| Historical CSV imports and duplicate detection | VERIFIED WORKING |
| Private document vault and authorized downloads | VERIFIED WORKING with local storage; live R2 IMPLEMENTED BUT NOT VERIFIED |
| Document quarantine and owner release | VERIFIED WORKING |
| Tax year workspaces and compliance calendar | VERIFIED in integration tests and in the owner browser workflow |
| Entity-scoped accountant access, invitations, revocation | VERIFIED WORKING |
| Accountant authenticator login | VERIFIED WORKING in automated tests |
| Accountant requests | VERIFIED WORKING |
| Accountant export package and CSV formula protection | VERIFIED WORKING |
| Malware scanning | UNAVAILABLE; quarantine and owner release are enforced |
| Bank and payment processor integrations | DEFERRED |
| External notifications | DEFERRED |
| Automatic tax calculations, depreciation, and filings | DEFERRED |

## Recommendation

**NO-GO for production release** until the owner approves the release and the production items above are resolved. The feature is usable for local review on the isolated development database.
