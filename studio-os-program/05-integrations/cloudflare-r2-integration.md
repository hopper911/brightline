# Object storage integration status (Day 6)

## Current credentials in local env

`R2_*` resolves to DigitalOcean Spaces bucket `brightline-images` (production marketing/client media). This is **not** an isolated Studio OS development bucket.

## Day 6 policy

| Mode | When | Behavior |
| --- | --- | --- |
| `local` (default) | `STUDIO_OS_ALLOW_R2_INGEST` unset | Write under `.studio-os-local-storage/studio-os/dev/…` |
| `r2` | `STUDIO_OS_ALLOW_R2_INGEST=1` | `putObjectBuffer` only for keys under `studio-os/dev/` |

**Remote cloud ingest: NOT VERIFIED in Day 6.**

## Authorization required

1. Create dedicated `brightline-studio-os-dev` bucket (or R2 bucket).  
2. Issue scoped access keys (write only `studio-os/dev/*`).  
3. Document env overlay in `.env.development.local` without committing secrets.  
4. Re-run integration with `STUDIO_OS_ALLOW_R2_INGEST=1`.
