# Environment configuration matrix — Day 12

## Production (do not use for Day 12)

- Neon `ep-icy-field-ahhobt3q`  
- Storage `brightline-images`  
- Live auth/integrations as currently configured  

## Development (verified)

| Variable class | Expectation |
| --- | --- |
| `DATABASE_URL` / `DIRECT_URL` | Host contains `ep-snowy-smoke-awnivpd8` |
| `STUDIO_OS_DEV_ENDPOINT_ID` | `ep-snowy-smoke-awnivpd8` |
| Storage | Local `.studio-os-local-storage/` preferred; **no** prod Spaces writes |
| `STUDIO_OS_AI_*` | Disabled or mock |
| Automation email/webhook | mock / disabled |
| `ADMIN_ACCESS_CODE` / `ADMIN_SESSION_SECRET` | Local only |

## Staging (prepared, not deployed)

Same isolation rules as development:

- Dedicated DB (studio-os-dev or approved preview branch)  
- No production secrets  
- AI/email/n8n/Stripe disabled or mock  
- `robots` noindex / Vercel deployment protection  
- Object storage: only `studio-os-dev-assets` if authorized — else disable hosted delivery claims  

Never copy production env into preview.
