# Pricing and estimation methodology (proposed)

**Do not treat project fees as profit.** Separate labor, infra, third-party APIs, contingency, and retainers.

## Cost building blocks

| Component | Notes |
| --- | --- |
| Discovery effort | Hours for workshops, interviews, write-up |
| Engineering | Design + implementation |
| Integration complexity | Number of systems × auth × failure modes |
| Data migration | Volume, quality, dual-write needs |
| Security | Authz, secrets, environment isolation |
| Testing | Unit, DB, UAT support |
| Deployment / release prep | Staging gates; production only if authorized |
| Documentation / handoff | Runbooks, training |
| Communication / PM | Status, CR handling |
| Uncertainty contingency | Typically 15–25% for integration-heavy work |
| Third-party expenses | Hosting, OpenAI, email, n8n — pass-through or client-owned |
| Support retainer | Separate from build |

## Worksheet fields

Estimated hours · internal cost rate · proposed billable rate · external costs · contingency % · fixed/T&M price · milestones · exclusions.

## Illustrative synthetic estimates (not real contracts)

### Scenario 1 — Photography studio assessment  
Assessment only: ~8–12h → **Package A ~$1,000** proposed.

### Scenario 2 — Inquiry→CRM→notify automation  
Discovery 1d + build 2–3w: **Package B ~$4,500** proposed; email stays sandbox until verified.

### Scenario 3 — Internal ops OS (CRM+projects+assets local)  
Phased **Package D** starting **~$15,000** proposed after assessment; cloud delivery and live AI priced as options after gates.

## Payment milestones (typical)

1. Kickoff deposit 30–40%  
2. Mid-phase / demo 30–40%  
3. Acceptance 20–40%  

Owner sets final rates.
