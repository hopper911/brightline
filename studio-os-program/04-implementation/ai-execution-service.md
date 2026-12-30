# AI execution service

**Path:** `brightline/lib/modules/studio-ai/service.ts`

## APIs

- `analyzeLead` / `generateProjectBrief` / `listLeadAIExecutions` / `getAIExecution` / `reviewExecution` / `retryAIExecution`

## Sequence

1. Authz → load lead → config → sanitize context → fingerprint  
2. Daily budget → create PENDING → activity  
3. Provider call **outside** DB transaction  
4. Zod validate → persist SUCCEEDED/FAILED → activity  

Idempotent: same fingerprint + SUCCEEDED + PENDING_REVIEW returns existing unless `forceRegenerate`.
