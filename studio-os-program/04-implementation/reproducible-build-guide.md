# Reproducible build guide — Day 12

## Environment

| Item | Value |
| --- | --- |
| Package manager | npm workspaces (`brightline-root` → `brightline`, `tools`) |
| Lockfile | `/package-lock.json` (workspace root) |
| App engines | `node: 24.x` (CI); local verification also ran on **Node 22.22.0** with EBADENGINE warnings |
| Prisma | `@prisma/client` / `prisma` **5.22.0** |
| Sharp | **0.35.6** (manifest + root override) |

## Host FS deadlock workaround

Reading some files under the Desktop working tree can fail with `Resource deadlock avoided` (same class as Prisma CLI issues). Day 12 used a **clean workspace**:

```bash
# Python/os.read copy of package.json, package-lock.json, brightline/, tools/, studio-os-program/
# excluding node_modules, .next, .env*, local storage, secrets
DEST=/tmp/studio-os-day12-build
cd "$DEST"
npm install --legacy-peer-deps --ignore-scripts --no-audit --no-fund
cd brightline
npx prisma generate --schema=./prisma/schema.prisma
npx next build --webpack
```

### Why not `npm ci`?

Lockfile is incomplete relative to current manifests (missing entries / peer conflicts with nodemailer vs next-auth). Documented remediation: authorized lockfile refresh after commit. Until then use `npm install --legacy-peer-deps`.

### Prisma generate

Prefer project-local `npx prisma@5.22.0` after install. Isolated `/tmp/prisma-gen-*` remains valid if host CLI deadlocks.

## Verification commands

```bash
npm run test:studio-os
npm run test:studio-os:db   # requires STUDIO_OS_DEV_ENDPOINT_ID + studio-os-dev URL
npm run lint                # 0 errors expected
npm run typecheck           # full-repo may fail on pre-existing non–Studio OS errors
npm run build               # prisma generate + next build
```

## Cleanup

Remove `/tmp/studio-os-day12-build` when finished; never commit `/tmp` artifacts or `.env.local` copies.
