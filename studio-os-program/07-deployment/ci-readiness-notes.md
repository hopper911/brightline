# CI readiness notes — Day 11

## Existing

- `.github/workflows/ci.yml` — lint, typecheck, unit tests, migration safety, env template; e2e job with ephemeral Postgres  
- `deploy.yml` — main only; migrate gated separately (`prod-migrate.yml`)  
- `npm-audit.yml` present  

## Studio OS guidance

- Do **not** wire `test:studio-os:db` to production secrets.  
- DB integration requires `STUDIO_OS_DEV_ENDPOINT_ID` + matching `DATABASE_URL`.  
- Prefer optional CI job with dedicated Neon branch or skip when marker absent.  
- Keep `prisma generate` on lockfile 5.22.x.  
- Playwright auth state must remain gitignored.

## Day 11 local validation

Studio OS unit + guarded DB suites executed locally against studio-os-dev. External CI not triggered (no push).
