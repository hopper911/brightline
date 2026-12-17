# Repository migration map (logical — no file moves)

| Existing path | Current responsibility | Proposed module | Destination (future) | Reuse | Risk | Dependencies |
| --- | --- | --- | --- | --- | --- | --- |
| `app/api/contact` | Public inquiry | CRM | keep + CrmService | High | Low | Turnstile, Resend |
| `Lead` / admin leads | Legacy CRM | CRM | façade → StudioLead | Med | Med | Dual model |
| `StudioLead` | Studio CRM | CRM | canonical | High | Low | — |
| `StudioClient` + forms/docs | Onboarding | Onboarding | keep | High | Low | — |
| `StudioProject` + `/api/projects/*` | Projects + automation | Projects | keep REST | High | Med | Bearer auth |
| `StudioTask` / schedule | Ops | Projects | keep | High | Low | — |
| `WorkProject` / portfolio | Marketing CMS | Presentation + Projects publish | keep parallel until publish unified | High | Med | Public site |
| `tools/upload-watcher.mjs` | Ingest | DAM | keep in tools | High | Med | R2, Sheet |
| `tools/doPost.gs` | Sheet webhook | DAM adapter | keep; formula-safe | High | High if edited | Sheet |
| `lib/storage-r2.ts` | Object storage | Platform/storage | keep | High | Low | R2 env |
| `StudioMedia` | Asset registry | DAM | canonical | High | Low | Projects |
| `MediaAsset` | Legacy media | DAM | migrate later | Med | Med | — |
| `Gallery*` | Legacy client gallery | ClientExp | migrate → StudioGallery | Med | High | Tokens |
| `StudioGallery*` | Studio gallery | ClientExp | **canonical** | High | Low | — |
| `DeliveryPackage*` | Delivery | ClientExp | keep | High | Low | R2 |
| `StudioInvoice` / Stripe | Finance | Finance | keep | High | Med | Webhook |
| `/accountant` | Finance UI | Finance | keep | High | Low | Permissions |
| `lib/ai/*` | AI assists | Intelligence | keep + approval gate | High | Med | OpenAI |
| `ops/n8n/*` | External automation | Automation adapter | keep JSON | High | Med | Secrets |
| Airtable (external) | Ops SoT (docs) | Automation adapter | read/write via API only | Med | High dual-write | n8n |
| `lib/integrations/sheetsProvider.ts` | Placeholder | Automation | implement or remove flag | Low | Low | — |
| `proxy.ts` + `lib/truth` | Security baseline | Platform | **never weaken** | High | Critical if changed | — |
| `lib/admin-session.ts` | Admin auth | Platform | bridge | High | Med | — |
| `lib/platform/**` | Future identity | Platform | target RBAC | Med | High cutover | — |
| `lib/auth.ts` (next-auth stub) | Compatibility | Platform | remove later | Low | Low | — |
| Desktop `studio-os-standalone` | Parallel UI | — | **freeze** | None in MVP | Confusing | — |

## Repository disposition

| Tree | Action |
| --- | --- |
| `brightline` + `tools` | Canonical — remain |
| `docs/studio-os`, `ops/n8n` | Remain as runbooks/adapters |
| Desktop Studio OS | Freeze; no Day 3 port |
| MiroTech product apps | Out of scope |
