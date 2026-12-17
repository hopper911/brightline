# Post-sprint engineering roadmap

**Not part of the completed 14-day feature implementation. Do not execute during Day 14.**

## Gate A — Preserve the implementation

- Review working tree on `feature/studio-os-day-04-crm` (and related dirty state)  
- Exclude confidential files (`.env`, credentials, client PII dumps)  
- Create **authorized** Git checkpoint when owner approves  
- Verify repository recovery from that checkpoint  

## Gate B — Reproducibility

- Resolve npm lockfile drift; restore `npm ci` path if possible  
- Establish supported Node.js version in docs/CI  
- Resolve full-repository TypeScript debt blocking clean `tsc`  
- Verify fresh database reconstruction from migrations  
- Reassess dependency vulnerabilities (including sharp nesting notes)  

## Gate C — Demonstration

- Authenticated browser fixtures  
- Execute complete SO-001  
- Capture **actual** application screenshots  
- Record a repeatable local demonstration  

## Gate D — Isolated infrastructure

- Provision authorized **private** object storage (dev/staging only)  
- Verify scoped credentials  
- Verify signed URLs  
- Verify hosted delivery compatibility  

## Gate E — Protected staging

- Review deployment configuration  
- Obtain deployment authorization  
- Execute protected staging deploy  
- Verify hosted browser workflows  

## Gate F — Optional live integrations

- Controlled OpenAI evaluation (spend ceiling)  
- Local or approved n8n verification  
- Controlled email verification  
- Stripe only if business requirements justify  

**Production remains NO-GO until gates and business acceptance explicitly say otherwise.**
