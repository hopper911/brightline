# Staging deployment plan — Day 12

## Intent

Protected Vercel **preview** or dedicated staging project for Studio OS demonstration.

## Prerequisites (all required)

1. Reviewed git checkpoint authorized & pushed to non-production branch  
2. Preview env vars: studio-os-dev (or approved DB), no prod secrets  
3. AI/email/n8n/Stripe disabled  
4. Deployment protection / password  
5. Storage: local-disabled messaging OR authorized `studio-os-dev-assets`  
6. Build command: workspace `npm run build -w brightline` (or equivalent)  
7. Confirm `deploy.yml` will not promote production  

## Explicit authorization request

> Authorize MiroTech FDE to push `feature/studio-os-day-04-crm` and create a **Vercel preview** with isolated env (studio-os-dev, mock integrations, deployment protection). No production domain, DNS, or env changes.

## Not executed

No Vercel deployment performed on Day 12.
