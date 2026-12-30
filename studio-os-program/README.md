# Studio OS Program — MiroTech FDE Engagement

**Program:** MiroTech Solutions — Forward Deployed Engineering  
**Client:** Bright Line Photography (BRIGHTLINE Photography)  
**Solution:** Studio OS  
**Project ID:** FDE-SO-001  
**Documentation root:** `/Users/kiril/Desktop/brightline/studio-os-program`

This workspace holds Day 1+ discovery, audit, architecture, backlog, and case-study artifacts for consolidating Bright Line photography systems into Studio OS.

## Scope

| In scope | Out of scope |
| --- | --- |
| Brightline npm workspaces monorepo (`brightline` + `tools`) | MiroTech product apps under Desktop/Mirotech |
| Existing Studio OS docs/ops (`docs/studio-os`, `ops/n8n`, Airtable packs) | `my-neon-app` Vite scaffold |
| Light inventory of Desktop `studio-os-standalone` / `Studio 0S` | In-Transit-Remotion / DaVinci personal pipelines |
| Production site surfaces: public, admin, studio, accountant, client | Application source code modifications |

## Directory map

| Folder | Contents |
| --- | --- |
| `01-discovery/` | Business overview, requirements, workflow, stakeholders, metrics, Day 1 report |
| `02-technical-audit/` | Repo, tech, app, DB, API, infra, security, capability, debt |
| `03-architecture/` | Current/proposed architecture, data flow, integration map |
| `04-implementation/` | Backlog, priority matrix, sprint roadmap |
| `05-integrations/` | Integration inventory |
| `06-testing/` | Workflow test plan, baseline results |
| `07-deployment/` | Deployment inventory |
| `08-case-study/` | Evidence register, engineering competencies |

## Status

See [PROJECT_STATUS.md](./PROJECT_STATUS.md).

## Evidence discipline

- **Fact:** verified by file inspection, schema, lockfile, or safe local command output.
- **Assumption:** inferred; requires business-owner or runtime validation.
- **Blocked:** requires credentials, production mutation, or destructive access not authorized on Day 1.

Do not commit secrets. Env var **names** only. Do not modify application source from this program workspace.
