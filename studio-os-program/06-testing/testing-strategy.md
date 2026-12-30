# Testing strategy — Studio OS

## Pyramid

| Layer | Scope | Tools | Env |
| --- | --- | --- | --- |
| Unit | Domain services, Zod, state transitions | Vitest | Node, mocked Prisma |
| Integration | Prisma against ephemeral DB; R2 mocked | Vitest/CI | CI Postgres |
| API contract | `/api/projects`, webhooks | Vitest + OpenAPI examples | CI |
| Authz | CSRF, role matrix, token isolation | Vitest + proxy helpers | CI |
| Workflow SM | Illegal transitions | Vitest | CI |
| Webhook | Stripe signature / idempotency | Vitest fixtures | CI |
| AI validation | Zod schemas / fixtures | Vitest | CI (no live OpenAI required) |
| E2E | SO-001 synthetic | Playwright | Preview or CI app |

## SO-001 priority

Synthetic: Example Architecture LLC · $2,500 · 25 images.  
Cover: inquiry→…→payment on preview with Stripe **test** mode. Never real customers.

## Module critical behaviors

| Module | Critical behavior | Expected | Failure | Data | Verify | Env |
| --- | --- | --- | --- | --- | --- | --- |
| CRM | createLead | StudioLead NEW | invalid email | synthetic | unit+API | CI |
| Onboarding | convertLead | StudioClient | dup | synthetic | unit | CI |
| Projects | transition | history row | illegal | synthetic | unit | CI |
| DAM | register media | unique key | bad MIME | fixture file | unit | CI |
| Client | token scope | deny other gallery | stolen token | synthetic | e2e | preview |
| Finance | webhook idempotent | single PAID | replay | stripe fixture | unit | CI |
| Automation | outbox retry | DEAD after max | 500s | synthetic | unit | CI |
| AI | proposal only | no auto-publish | bad JSON | fixture | unit | CI |
| Platform | CSRF | 403 | cross site | — | unit | CI |

## Quality gates before production

1. Vitest green (including truth/authz).  
2. Typecheck green.  
3. Migration safety check.  
4. Playwright package/gallery smoke.  
5. No secrets in logs.  
6. Human SoT/gallery sign-off for first cutover.  
