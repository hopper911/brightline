# Support and maintenance (proposed)

**Subject to owner review. No 24/7 or SLA guarantees are offered without demonstrated capacity.**

## Post-implementation options

| Area | What MiroTech can do | Boundary |
| --- | --- | --- |
| Monitoring | Review health endpoints / logs client provides | Not managed SRE |
| Bug fixes | Defects in delivered scope during agreed window | Not new features |
| Integrations | Maintain contracts MiroTech built | Third-party outages are vendor’s |
| Dependencies | Advise on upgrades; apply agreed patches | Major framework upgrades = CR |
| Workflow tweaks | Small config/rule changes | Material scope = CR |
| Analytics | Metric definition updates | New data domains = CR |
| AI usage | Review cost/error logs if instrumented | Live model spend is client’s |
| Docs | Keep runbooks current for delivered system | Full knowledge-base rebuild = CR |

## Proposed engagement structures

### 1. Warranty window (included with implementation)

- Duration: **30 days** after acceptance (proposed default)
- Covers: defects vs accepted criteria in delivered code
- Excludes: new features, third-party failures, infra the client owns, undocumented environments

### 2. Light retainer (proposed)

- **Monthly hours bank** (e.g. 4–8 hours) at proposed rate
- Use for: questions, small fixes, dependency bumps, monitoring review
- Unused hours: roll max 1 month or forfeit (owner policy)
- Response: **business-hours**, target acknowledgment within **2 business days** (goal, not SLA)

### 3. Project-based support

- Defined CR / mini-SOW for larger changes
- Estimated via pricing worksheet before work starts

### 4. Emergency support

- Not pre-sold as on-call
- Best-effort during business hours; after-hours only if owner explicitly agrees per incident
- Premium rate may apply (proposed; owner sets)

## Clear distinctions

| Category | Who pays / owns |
| --- | --- |
| Included support | Warranty / retainer hours |
| Additional implementation | Change request / new package |
| Emergency support | Separate agreement |
| Third-party incidents | Client + vendor; MiroTech assists if retained |
| Infrastructure (hosting, DB, storage, AI API) | Client (or client’s vendors) |

## Small-consultancy reality

- Single primary engineer capacity unless specialists contracted  
- Concurrent client load limits emergency response  
- AI-assisted development ≠ multi-engineer team  
- Support capacity must be reviewed before selling retainers  

## Studio OS implication

Flagship system is **local release candidate**. Do not sell production support for Studio OS production until Gates E–F (hosted + live integrations) and client acceptance on a deployed environment.
