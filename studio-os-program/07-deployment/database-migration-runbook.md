# Database migration runbook — Studio OS

## Preconditions

1. Confirm target host includes `ep-snowy-smoke-awnivpd8` (dev) — **never** `ep-icy-field-ahhobt3q`.  
2. Run `node scripts/assert-db-target-safe.mjs --require-dev-marker`.  
3. Backup/snapshot available on Neon for the target branch.  
4. Prisma **5.22.x** matching lockfile.

## Apply (development)

Preferred when CLI healthy:

```bash
source /tmp/day09-env.sh   # or project .env.development.local
npm run db:guard           # if scripted
npx prisma migrate deploy
npx prisma generate
```

If local Prisma FS deadlock: apply SQL file with `psql "$DIRECT_URL" -f prisma/migrations/<name>/migration.sql` then insert `_prisma_migrations` row **only if SQL succeeded**.

## Production

Blocked on Day 11. Use gated `prod-migrate.yml` / human review only after staging success.

## Rollback

Additive Day 11 tables can be dropped on **dev** only after approval. Do not roll back production without a written plan.
