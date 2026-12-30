# Analytics operations guide

## Access

- UI: `/admin/studio-analytics` (admin session)
- API: `/api/admin/studio-analytics*` (authorizeAdminRequest)
- Export: POST with CSRF

## Safety

- Confirm `STUDIO_OS_DEV_ENDPOINT_ID` before any DB work
- Treat all studio-os-dev numbers as demonstration unless production reporting is separately authorized
- Never enable `includeTestInvoices` for customer-facing financial claims

## Prisma FS note

Host FS errno -11 / deadlock may block `prisma` CLI; Day 9 workaround: generate via isolated Prisma 5.22 install matching locked `^5.22.0`. Prefer that over upgrading major versions.
