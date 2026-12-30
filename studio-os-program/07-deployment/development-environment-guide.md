# Development environment guide — Day 3

## Repo

- App: `/Users/kiril/Desktop/brightline/brightline`  
- Branch: `feature/studio-os-day-03-foundation`  
- Workspaces root: `/Users/kiril/Desktop/brightline`

## Safe commands

```bash
cd brightline
node ../node_modules/vitest/vitest.mjs run lib/shared lib/modules
# After Prisma CLI healthy:
npx prisma validate
npx prisma generate
# Apply ONLY on proven non-prod:
# npx prisma migrate deploy
```

## Migrations

- Main deploy **does not** migrate (`deploy.yml` updated).  
- Production: `.github/workflows/prod-migrate.yml` (manual).  
- Day 3 SQL not applied anywhere.

## Isolation checklist before any migrate

1. Confirm Neon **branch name** is preview/dev (not primary).  
2. Confirm hostname ≠ production primary.  
3. Snapshot/PITR awareness.  
4. Review SQL for DROP (Day 3 file has none).
