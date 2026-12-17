# SO-001 asset verification

**Client:** Example Architecture LLC  
**Contact:** Alex Morgan (synthetic)  
**Project:** Commercial architecture photography  

## Executed (automated)

1. Convert QUALIFIED lead → StudioProject on studio-os-dev  
2. Synthetic export dir with 3 JPEGs  
3. Dry-run plan = 3  
4. Execute ingest → 3 READY + THUMB/WEB_FULL  
5. Local objects under `.studio-os-local-storage/studio-os/dev/…`  
6. Re-ingest → 3 duplicates, still 3 rows  
7. Client actor rejected  

## Blocked / not executed

- Browser asset library click-through  
- Cloud object HEAD on production-isolated bucket (bucket missing)  
- 25-image commercial volume (synthetic used 3)
