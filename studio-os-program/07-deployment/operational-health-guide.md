# Operational health guide — Studio OS

## Liveness

Process responds on `GET /api/studio-os/health` with `checks.app = ok`.

## Readiness

`checks.database = ok` required for `ok: true` (HTTP 200). Optional AI/automation disabled ≠ unhealthy.

## Admin diagnostics

`GET /api/admin/studio-os/health` (admin session):

- Queue pending / processing / dead-letter  
- Pending older than 24h  
- Feature flags (modes only — no DSNs)

## Recommended cadence

- After deploy smoke: public health  
- Daily ops: admin health + automations UI  
- Weekly: data quality / analytics completeness flags
