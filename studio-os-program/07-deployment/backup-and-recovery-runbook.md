# Backup and recovery runbook — Studio OS

**No RTO/RPO promised** without measured agreement.

## Database

| Item | Guidance |
| --- | --- |
| Provider | Neon (dev project `brightline-studio-os-dev`) |
| Backups | Use Neon branch/snapshot UI — verify retention in console (do not assume) |
| Accidental bad data | Prefer point-in-time / branch restore onto a **new** branch; never reset prod |
| Migration failure | Stop; do not mark applied; restore branch if partial DDL |

## Storage

| Item | Guidance |
| --- | --- |
| Local | `.studio-os-local-storage/` — filesystem backup of synthetic trees |
| Cloud | Blocked until `studio-os-dev-assets` exists; restore via object versioning if enabled |

## Automation interruption

- Expired leases reclaimable by `claimPendingEvents`  
- Durable delivery keys prevent duplicate side effects on restart  
- Dead-letter visible in admin automations + admin health  

## Credential exposure

1. Rotate DB/storage/AI/webhook secrets immediately.  
2. Invalidate sessions if session secret leaked.  
3. Review audit/logs for abuse window.  
4. Do not commit rotated values.

## Operator

Studio technical owner (Bright Line) with MiroTech FDE support during engagement.
