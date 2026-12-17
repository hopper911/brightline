# Asset ingestion pipeline

```mermaid
flowchart TD
  LR[Lightroom export folder] --> CLI[studio-os:ingest]
  CLI -->|dry-run| Plan[List planned files]
  CLI -->|execute| Val[MIME magic + size + path safety]
  Val --> Hash[SHA-256]
  Hash -->|duplicate| Stop[Return existing asset]
  Hash --> Row[StudioMedia PENDING]
  Row --> Store[Local FS or gated R2]
  Store --> Sharp[THUMB + WEB_FULL WebP]
  Sharp --> Der[StudioMediaDerivative]
  Der --> Ready[READY + asset.activity events]
```

## Commands

```bash
npm run db:guard
npm run studio-os:ingest -- --project <uuid> --source /path/to/export --dry-run
npm run studio-os:ingest -- --project <uuid> --source /path/to/export --execute
```

Original photography files are never modified or deleted.
