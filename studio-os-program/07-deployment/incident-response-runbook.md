# Incident response runbook — Studio OS (Day 11)

## Severity

- **SEV1:** Customer data exposure, unauthorized access, payment integrity  
- **SEV2:** Automation storm, mass failed deliveries, analytics wrong revenue labeling  
- **SEV3:** Single-project asset/gallery defect  

## Immediate actions

1. Confirm environment (prod vs staging vs studio-os-dev).  
2. Disable live automation/email/AI flags if amplifying.  
3. Preserve logs (structured JSON) — do not paste secrets into tickets.  
4. For auth incidents: rotate secrets; force logout.  
5. For storage: freeze writes; switch to local if cloud mis-pointed.

## Contacts

- Studio owner / MiroTech FDE  
- Neon / Vercel / storage provider consoles as applicable  

## Post-incident

Update risk register; add regression test; authorize hotfix commit only after review.
