# Delivery packaging (Day 7)

**Models:** `StudioDeliveryPackage` / `StudioDeliveryPackageItem` (not WorkProject `DeliveryPackage`)

## Statuses

`DRAFT` → `READY` → `PUBLISHED` (downloadable) → `ARCHIVED`

Generating a package does **not** mark the project business status `DELIVERED`; that requires a **published** package plus `ProjectService` gate.

## Downloads

`GET /api/client/studio-delivery/[token]/items/[id]/download`

- Token must resolve to `PUBLISHED` package  
- Streams local object under `studio-os/dev/` only  
- Path traversal blocked via `isStudioOsDevAssetKey` + root jail  

## Cloud signed URLs

**Blocked** until isolated bucket `studio-os-dev-assets` is provisioned and authorized.
