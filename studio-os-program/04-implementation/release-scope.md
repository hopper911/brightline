# Day 12 — Staging release scope

**Target:** Protected staging demonstration (not production)  
**Primary verified path:** Local + studio-os-dev database demonstration  
**Hosted path:** Restricted until isolated object storage + authorized preview deploy

## Required demonstration capabilities

| Capability | Staging expectation |
| --- | --- |
| Public inquiry → StudioLead | Required |
| CRM qualify / convert | Required |
| Client + project + 10 tasks + schedule | Required |
| Asset ingest + READY + derivatives | **Local operator workflow** (CLI); hosted library metadata OK |
| Private galleries / selections / approvals | Required |
| Authorized delivery | Local FS delivery verified; **hosted delivery restricted** without cloud bucket |
| TEST invoices + PDF | Required (clearly labeled) |
| Mock AI + human review | Required (live OpenAI deferred) |
| Internal automation (mock adapters) | Required |
| Studio analytics + CSV | Required (demonstration labels) |
| Public + admin health | Required |

## Deferred / optional

- Live OpenAI, n8n, email, Stripe  
- Production customer migration  
- Public commercial launch  

## Cloud storage impact

`brightline-images` (production) must **not** receive staging writes.  
Proposed isolated bucket: `studio-os-dev-assets` — **not provisioned** without separate authorization.

**Consequence:** A Vercel-hosted staging app must **not** advertise persistent asset delivery as working unless the isolated bucket is verified. Prefer:

1. **Full local demo** — ingest CLI + `.studio-os-local-storage/` + studio-os-dev  
2. **Restricted hosted demo** — CRM/AI/automation/analytics/galleries metadata; asset bytes local-only or disabled with explicit UI limitation  

## Production

**NO-GO** under Day 12 authorization scope.
