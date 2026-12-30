# Digital asset pipeline architecture

## Pipeline

```mermaid
flowchart LR
  LR[Lightroom_export] --> Disk[Watch_folder]
  Disk --> Val[Validate_MIME_size]
  Val --> Proc[Sharp_derivatives]
  Proc --> R2[R2_upload]
  R2 --> Sheet[Sheet_ledger_non_SoT]
  R2 --> DB[StudioMedia_register]
  DB --> Gal[StudioGallery]
  Gal --> Del[Signed_delivery]
```

**Execution environment:** local `tools/` watcher + Sharp — **not** long-running work inside Vercel request handlers (Hobby CPU/transfer).

## Derivatives (Bright Line)

| Kind | Purpose |
| --- | --- |
| THUMB | UI grids |
| WEB_FULL | Web/gallery |
| SOCIAL | Optional social crops |
| ARCHIVE / PRINT | Long-term / print (keys may stay offline or R2 cold) |

## Conventions

| Topic | Rule |
| --- | --- |
| Naming | Preserve export basename; slugify unsafe chars |
| Asset ID | Neon `StudioMedia.id` |
| R2 keys | Existing vault prefixes (`lib/r2-key`, vault helpers) — do not invent conflicting trees without migration |
| Metadata | width/height/bytes/contentType; Exif optional via tools scripts |
| Validation | `ALLOWED_UPLOAD_MIME_TYPES`; reject SVG/HTML |
| Auth upload | Admin/signed PUT only |
| Duplicates | Unique r2Key; content-hash optional later |
| Failures | Leave Sheet status failed; retry upload; alert operator |
| Versioning | New derivative row or new key; don’t clobber archive blindly |
| Access | Public CDN for marketing; signed/expiring for private delivery packages |
| Lifecycle | Align with vault policies; no bulk delete via serverless loops (Hobby) |

## Gallery publication

Attach `StudioMedia` → `StudioGalleryMedia` → publish → client token. Legacy `Gallery*` migrate later.

## Sheet safety

Apps Script / tools must **not** overwrite formula cells (project rule).
