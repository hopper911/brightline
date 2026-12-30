# Architecture diagram index — Studio OS

**Audience legend:** E = executive · T = technical · O = operations  

All diagrams are Mermaid source under `source-diagrams/`. Static SVG/PNG rendering was not automated on Day 13 (no guaranteed renderer in-session). Treat Mermaid as canonical.

| # | Diagram | File | Audience | Status key |
| --- | --- | --- | --- | --- |
| 1 | System context | `01-system-context.mmd.md` | E/T | Implemented local; staging proposed |
| 2 | Containers | `02-containers.mmd.md` | T | Implemented |
| 3 | Domain modules | `03-domain-modules.mmd.md` | T | Implemented |
| 4 | Business lifecycle | `04-business-lifecycle.mmd.md` | E/O | Implemented (synthetic) |
| 5 | Lead conversion sequence | `05-lead-conversion.mmd.md` | T | DB-verified |
| 6 | Database overview | `06-database-overview.mmd.md` | T | Implemented on studio-os-dev |
| 7 | Asset ingestion | `07-asset-ingestion.mmd.md` | T/O | Local verified; cloud proposed |
| 8 | Gallery approval | `08-gallery-approval.mmd.md` | T | DB-verified |
| 9 | Secure delivery | `09-secure-delivery.mmd.md` | T | Local verified; cloud blocked |
| 10 | AI + HITL | `10-ai-hitl.mmd.md` | T | Mock verified; live deferred |
| 11 | Outbox | `11-outbox.mmd.md` | T | Implemented |
| 12 | Automation retry | `12-automation-retry.mmd.md` | T | Implemented |
| 13 | BI data flow | `13-bi-data-flow.mmd.md` | T | Implemented |
| 14 | Security boundaries | `14-security-boundaries.mmd.md` | T | Implemented |
| 15 | Environment separation | `15-environment-separation.mmd.md` | T/O | Dev verified; staging proposed; prod untouched |
| 16 | Release architecture | `16-release-architecture.mmd.md` | T | Local build verified; hosted proposed |

**Status colors in prose:** Implemented · Locally verified · Mock · Proposed · Deferred
