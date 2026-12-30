# Lightroom → Studio OS (Day 6)

## Recommended export

1. Create/select Studio OS project (Day 5 convert).  
2. Export JPEG/TIFF/PNG/WebP to a dedicated folder (e.g. `Exports/SO-001/`).  
3. Prefer full-resolution JPEG for ingest; WebP derivatives are generated downstream (avoid double WebP compression from LR when possible).  
4. Wait until export completes (ingest skips changing files).  
5. Run:

```bash
npm run studio-os:ingest -- --project <projectId> --source /path/to/Exports/SO-001 --dry-run
npm run studio-os:ingest -- --project <projectId> --source /path/to/Exports/SO-001 --execute
```

## Naming

Preserve basenames; unsafe path characters rejected. Do not put client emails in filenames or R2 keys.

## Existing watchers

`tools/upload-watcher.mjs` remains the T9 portfolio/Sheet path — **not** the Day 6 StudioMedia SoT. Do not dual-write without an explicit bridge later.
