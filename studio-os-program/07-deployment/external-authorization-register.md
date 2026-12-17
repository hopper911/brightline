# External authorization register — Day 11 → Day 12

Do **not** execute without explicit approval.

## Object storage

- Create private bucket `studio-os-dev-assets`  
- Scoped access keys (no production Spaces)  
- Synthetic upload + signed URL expiry verification  
- Cost: provider minimum storage/request charges (TBD by operator)

## OpenAI

- Synthetic live evaluation only  
- Model + max requests + max spend ceiling  
- Usage report after session  

## n8n

- Dev runtime; inactive import first  
- Signed webhook verification with durable replay  
- Synthetic execution only  

## Email

- Sandbox / verified test recipient only  
- No customer addresses  

## Version control

- Reviewed commit sequence (`proposed-commit-plan.md`)  
- Push authorization for `feature/studio-os-day-04-crm`  

## Deployment

- Isolated preview/staging  
- Env configuration review  
- Migration plan + rollback  
- **Not** production by default
