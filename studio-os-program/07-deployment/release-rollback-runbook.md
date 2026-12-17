# Release rollback runbook — Day 12

## Application (staging/preview)

- Redeploy previous successful preview deployment in Vercel  
- Or revert git commit on the feature branch and redeploy  
- Feature flags: disable AI/automation/email immediately via env  

## Database

- Prefer forward fixes over destructive down-migrations  
- Day 11 tables are additive — safe to leave in place on staging  
- Never reset production  

## Storage

- Disable ingest (`STUDIO_OS_ALLOW_R2_INGEST` unset)  
- Revoke staging credentials if leaked  
- Local storage unaffected by hosted rollback  

## Integrations

- Set automation/AI/email modes to `disabled`  

No production restore executed. No RTO/RPO promised.
