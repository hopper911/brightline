# Database ↔ storage consistency

Postgres and object storage are **not** one atomic transaction.

## Sequence

1. Validate project + file  
2. Insert PENDING `StudioMedia` (with checksum)  
3. Transition UPLOADING → upload source  
4. PROCESSING → write derivatives  
5. Verify local/object exists  
6. Upsert derivatives + mark READY  

## Partial failure

- Upload/process errors → `FAILED` + `processingError` + `asset.processing_failed`  
- Retry: delete FAILED row (+ derivatives) and re-ingest (dev-safe)  
- Duplicates after READY: checksum short-circuit  

Development cleanup limited to `studio-os/dev/` keys under local storage root.
