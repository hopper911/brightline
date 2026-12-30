# Screenshot capture plan — Day 13

**Current inventory:** none (`screenshot-inventory.md`). **No fabrication.**

## Prerequisites

1. App running locally against studio-os-dev (`ep-snowy-smoke-awnivpd8` verified)  
2. `node scripts/studio-os-playwright-auth-state.mjs` → `e2e/.auth/admin.json`  
3. Synthetic leads/projects/galleries only  
4. AI mock mode; no live secrets on screen  

## Priority views

| # | View | Route (approx.) | Capability |
| --- | --- | --- | --- |
| 1 | CRM overview | `/admin/studio-leads` | CRM |
| 2 | Lead detail | `/admin/studio-leads/[id]` | CRM |
| 3 | AI assist panel | lead detail | Mock AI |
| 4 | After convert | client/project links | Onboarding |
| 5 | Project workspace | admin project | Projects |
| 6 | Task list | project tasks | Production |
| 7 | Asset library | `.../assets` | Assets |
| 8 | Gallery admin | collaboration | Galleries |
| 9 | Client gallery | `/client/studio/...` | Approvals |
| 10 | Delivery | client delivery | Delivery |
| 11 | TEST invoice PDF UI | finance | Finance |
| 12 | Automations | `/admin/automations` | Automation |
| 13 | Studio analytics | `/admin/studio-analytics` | BI |
| 14 | Admin health JSON | (devtools) | Ops |

## Capture record template

`file | route | env=local+studio-os-dev | capability | date | synthetic=yes`

## Status

**Blocked for Day 13 package** — capture not executed in this documentation pass. Store future files under `08-case-study/screenshots/` with README rules.
