# Release checklist

Production release requires owner approval. No production migration, deployment, merge, filing, or external accountant invitation was performed.

## Completed in development

- [x] Feature branch `feat/business-accounting-center` based on `06e9c0e`.
- [x] Isolated local database `brightline_business_accounting_dev`.
- [x] Production endpoint `ep-gentle-surf-axdeb8ho` added to the database guard.
- [x] Additive migration applied to the development database and rehearsed on a separate local database.
- [x] Demonstration brands MiroTech Solutions and Bright Line Photography created locally.
- [x] 25 requested test scenarios passed.
- [x] Production build passed.
- [x] Owner and accountant pages loaded locally with an owner session.
- [x] Anonymous access to owner and accountant pages and download APIs was denied.

## Required before production

- [ ] Owner approval for production migration and deployment.
- [ ] Production backup and restore check.
- [ ] Decide how the accountant portal is included in deployment. `.vercelignore` excludes accountant portal files from CLI uploads.
- [ ] Confirm `ACCOUNTANT_SESSION_SECRET` is set in production.
- [ ] Verify business document storage against the production R2 bucket in a non-production environment.
- [ ] Resolve or accept the existing TypeScript errors, the existing lint error, and the 2 failing R2 prefix tests.
- [ ] Resolve the committed dependency lockfile mismatch that causes `npm ci` to fail.
- [ ] Review the migration with `prisma migrate diff` after applying it.
- [ ] Decide whether to load demonstration brands in production.
- [ ] Review changes before committing. Changes are currently uncommitted.

## Feature classification

| Feature | Classification |
| --- | --- |
| Business profiles and brands | VERIFIED WORKING |
| Formation checklist and registrations | VERIFIED WORKING |
| Accounting dashboard and summaries | VERIFIED WORKING |
| Financial accounts, transactions, categories, assets | VERIFIED WORKING |
| Historical CSV imports and duplicate detection | VERIFIED WORKING |
| Private document vault and authorized downloads | VERIFIED WORKING with local storage; live R2 IMPLEMENTED BUT NOT VERIFIED |
| Tax year workspaces and compliance calendar | IMPLEMENTED BUT NOT VERIFIED in the browser beyond page load |
| Entity-scoped accountant access, invitations, revocation | VERIFIED WORKING |
| Accountant TOTP | IMPLEMENTED BUT NOT VERIFIED by an automated login test |
| Accountant requests | VERIFIED WORKING |
| Accountant export package and CSV formula protection | VERIFIED WORKING |
| Admin navigation entry | VERIFIED WORKING |
| Malware scanning | DEFERRED |
| Bank and payment processor integrations | DEFERRED |
| External notifications | DEFERRED |
| Automatic tax calculations, depreciation, and filings | DEFERRED |

## Recommendation

**NO-GO for production release** until the owner approves the release and the production items above are resolved. The feature is usable for local review on the isolated development database.
