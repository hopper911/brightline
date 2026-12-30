# API and systems integration audit

## Internal HTTP surface

**Count:** 304 `route.ts` files under `brightline/app/api` [Fact].

| Namespace | Approx routes | Auth pattern | Purpose |
| --- | --- | --- | --- |
| `/api/admin/*` | 191 | Admin session cookie + CSRF on mutations | Mission Control |
| `/api/studio/*` | 43 | Admin/studio access + CSRF | Studio OS UI |
| `/api/accountant/*` | 20 | Accountant JWT / admin + CSRF | Finance portal |
| `/api/client/*` | 12 | Client gallery session | Client UX |
| `/api/projects/*` | 8 | Admin cookie **or** Bearer `AUTOMATION_API_SECRET` / `BL_INTERNAL_API_TOKEN` | n8n Studio OS |
| `/api/package/*`, `/api/final-package/*` | 12 | Access tokens + rate limits | Delivery |
| `/api/stripe/*` | 1+ | Stripe webhook signature | Payments |
| `/api/ai/*` | 2 | CSRF-protected admin/AI | AI features |
| `/api/cron/*` | 2 | `CRON_SECRET` | Follow-ups, platform jobs |
| `/api/contact` | 1 | Turnstile | Lead intake |
| `/api/platform/*` | 2 | Platform auth | Identity/SSO foundation |
| Others | media, upload, storage, images, maps, blog, site, og, auth | Mixed | Supporting |

## Key integrations

| Integration | Purpose | Source → Dest | Auth | Data | Trigger | Error/retry | Validation | Security | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R2 (S3 API) | Media storage | App/tools → R2 | Access keys | Objects/keys | Upload/presign | SDK errors | MIME allowlist | Secrets in env; signed URLs | Verified code | `lib/storage-r2.ts`, tools |
| Google Sheet webhook | Ingest ledger | Watcher → Apps Script → Sheet | Shared webhook contract | Rows/status/keys | File detect | Local retry [Assumption] | Column contract | Must not clobber formulas | Verified tooling | `tools/doPost.gs`, watcher |
| n8n → projects API | Publish automation | Airtable → n8n → Neon | Bearer | Project fields/copy | Status change | n8n retries [Assumption] | API schemas | Automation secrets | Artifacts present; live [Blocked] | `ops/n8n`, `lib/api/automation-auth.ts` |
| OpenAI | Copy / AI assists | App → OpenAI | API key | Prompts/JSON | Admin/n8n | App handling | Zod/parsers [Assumption] | Key env | Code present | `lib/ai/*` |
| Stripe | Checkout/pay | App ↔ Stripe | Secret + webhook secret | Invoice/payment ids | Invoice + webhook | Stripe retries | Signature verify | Webhook secret | Code present | `app/api/stripe/webhook` |
| Resend / SMTP-IMAP | Email | App ↔ providers | API/SMTP creds | Messages | Contact/studio | Provider | Allowlists | Secrets | Code present | emailProvider, contact |
| Canva OAuth | Design | Admin ↔ Canva | OAuth | Assets | User connect | — | OAuth state | Client secret | Present | `lib/canva/oauth.ts` |
| Turnstile | Bot filter | Browser ↔ CF | Site/secret | Token | Contact submit | Fail closed [Assumption] | Token verify | Secret | Env wired | `.env.example` |
| Cron | Jobs | Vercel cron → API | CRON_SECRET | Job payloads | Schedule | — | Secret | — | vercel.json crons | `vercel.json` |
| Mirotech content API | Cross-site | Brightline ↔ Mirotech | CONTENT_API_SECRET / handoff | Content | Ops | — | Secrets | Separate vault | Present | env + studio ops |
| Sheets Studio sync | CRM sheet sync | App → Sheets | — | rows | — | throws | — | — | **Mock/placeholder** | `sheetsProvider.ts` |

## Missing / duplicated

- No first-class Calendly webhook API [Assumption].
- Sheet ingest ≠ Airtable CRM (duplicated operational tracking).
- Standalone Studio OS may duplicate `/studio` APIs [Assumption — light inventory].

## Mermaid integration map

```mermaid
flowchart LR
  Browser[Browser]
  VercelApp[Next_on_Vercel]
  Neon[(Neon)]
  R2[(R2)]
  Sheet[Google_Sheet]
  AT[Airtable]
  N8N[n8n]
  Stripe[Stripe]
  OpenAI[OpenAI]
  Email[Resend_or_SMTP]
  Watcher[Local_watcher]

  Browser --> VercelApp
  VercelApp --> Neon
  VercelApp --> R2
  VercelApp --> Stripe
  VercelApp --> OpenAI
  VercelApp --> Email
  Watcher --> R2
  Watcher --> Sheet
  AT <--> N8N
  N8N --> VercelApp
  Stripe --> VercelApp
```

**Secrets policy:** names only — see infrastructure audit `.env.example` list. Never commit values.
