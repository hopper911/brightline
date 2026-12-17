# Storage environment guide

## Database

| Name | Endpoint | Use |
| --- | --- | --- |
| studio-os-dev | `ep-snowy-smoke-awnivpd8` | Day 5–14 writes |
| production | `ep-icy-field-ahhobt3q` | **Never** for Studio OS migrate/ingest |

Guards: `npm run db:guard`, `db:migrate:dev`, `test:studio-os:db`.

## Object storage

| Name | Status |
| --- | --- |
| Local `.studio-os-local-storage/` | Day 6–7 verified for Studio OS assets/delivery |
| Production Spaces `brightline-images` (`R2_*`) | **Do not write** for Studio OS ingest/delivery tests |
| Isolated cloud bucket | **Pending authorization** (see below) |

## Provisioning request — `studio-os-dev-assets` (NOT YET CREATED)

| Field | Proposal |
| --- | --- |
| Provider | Existing S3-compatible Spaces account used by `R2_*` (DigitalOcean AMS3) **or** Cloudflare R2 — operator choice |
| Bucket | `studio-os-dev-assets` |
| Access | Private by default; no public ACL |
| Credentials | Dedicated key: `s3:PutObject`, `s3:GetObject`, `s3:HeadObject`, `s3:ListBucket` **only** on this bucket (ideally prefix `studio-os/dev/`) |
| Must NOT | Share production `brightline-images` write credentials |
| Content | Synthetic Studio OS assets only |
| Env overlay | Non-committed `.env.development.local`: `STUDIO_OS_DEV_BUCKET`, endpoint, keys; enable with `STUDIO_OS_ALLOW_R2_INGEST=1` only after verification |
| Estimated cost | Free-tier / unused storage on existing account if available; confirm before create |
| Verification | Put + HeadObject under `studio-os/dev/projects/_probe/…` then delete probe object |

**Day 7 continues on local filesystem adapter until this request is approved and verified.**

## Prisma CLI deadlock workaround

If `npx prisma` fails with `Resource deadlock avoided`:

1. `npm install prisma@5.22.0` under `/tmp/prisma-gen`
2. `./node_modules/.bin/prisma generate --schema=<repo>/prisma/schema.prisma`
3. Apply SQL with guarded `psql "$DIRECT_URL" -f …`
4. Insert `_prisma_migrations` with real SHA-256 of the SQL file
