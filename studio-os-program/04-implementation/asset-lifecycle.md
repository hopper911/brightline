# Asset lifecycle

Statuses (`StudioMediaProcessingStatus` / `ASSET_TRANSITIONS`):

```
PENDING → UPLOADING → UPLOADED → PROCESSING → READY
                 ↘ FAILED ↗ (retry eligible)
```

READY requires verified source object + THUMB + WEB_FULL derivative rows.

Project status is **not** auto-advanced to delivered when assets become READY.
