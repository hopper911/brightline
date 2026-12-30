# Security architecture

**Baseline to preserve:** `lib/truth/security.ts`, `proxy.ts` CSRF, upload MIME, SSRF helpers (Day 1 SEC-01–03).

## Roles & permissions

| Capability | Admin | Studio operator | Photographer | Client | Automation |
| --- | --- | --- | --- | --- | --- |
| Public content publish | Y | Y | N | N | Limited projects API |
| CRM read/write | Y | Y | N | N | N (unless future scoped) |
| Project write | Y | Y | Y (assigned — future) | N | Y `/api/projects` |
| R2 admin tools | Y | Y | N | N | N |
| Gallery curate | Y | Y | Y | N | N |
| Gallery select | N | N | N | Y (own) | N |
| Invoice write | Y | Y | N | N | N |
| Accountant ledger | Y | perms | N | N | N |
| AI propose | Y | Y | N | N | Optional |
| AI approve→write | Y | Y | N | N | **N** |
| Manage secrets/config | Y | N | N | N | N |

*Photographer* may alias Studio operator in MVP if single-owner studio.

## Trust boundaries

```mermaid
flowchart TB
  Public[Public_website]
  Studio[Studio_OS_admin_studio]
  ClientP[Client_portal]
  DB[(Neon)]
  Store[(R2)]
  Ext[Stripe_OpenAI_n8n_Email]
  AI[OpenAI]
  Public -->|Turnstile_limited| Studio
  Studio -->|CSRF_session| DB
  ClientP -->|token_session| DB
  Studio --> Store
  ClientP -->|signed_URL| Store
  Ext -->|webhook_sig_or_bearer| Studio
  Studio -->|scrubbed| AI
```

## Controls checklist

| Control | Design |
| --- | --- |
| Authentication | Admin HMAC cookie; accountant JWT; client gallery session; automation Bearer |
| RBAC | Matrix above; PlatformUser target; bridge during transition |
| Resource isolation | Client tokens scoped to gallery/package; never cross-client listing |
| Input validation | Zod at boundaries |
| Uploads | MIME allowlist; no SVG/HTML |
| Private storage | Vault separation; signed downloads; package expiry |
| Webhooks | Stripe signature; cron secret |
| Secrets | Env only; names in docs |
| Audit | Platform + domain histories |
| Rate limits | Contact, package downloads, automation |
| Sensitive data | Redact in logs/AI |

## Day 1 risks prioritized

1. Gate prod migrate (SEC-08)  
2. Identity dualism (SEC-04)  
3. Automation Bearer scope (SEC-05)  
4. Client token hygiene (SEC-06)  
5. Sheet formula safety (SEC-09)

## Security acceptance tests (specify, don’t implement today)

- CSRF rejected on cross-site POST to `/api/admin/*`  
- SVG upload rejected  
- Client token cannot access other gallery  
- Stripe webhook rejects bad signature  
- Automation without Bearer → 401  
- Illegal project status transition → 422  

**No security code changes on Day 2.**
