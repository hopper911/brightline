# Business service foundation — Day 3

| Service | Module | Behavior implemented | Not implemented |
| --- | --- | --- | --- |
| `CrmService.createLead` | `lib/modules/crm` | Validate + authz + Prisma create (mockable) | Public contact UI wiring, AI qualify |
| `ProjectService.assertTransition` | `lib/modules/projects` | Zod + lifecycle guard | Persist status / stage history |
| Audit | `lib/shared/audit` | Structured log event | PlatformAuditEvent DB write |
| Authz | `lib/shared/authz` | Role matrix read/write | PlatformUser cutover |
| Logger | `lib/shared/logging` | JSON + redaction | Sentry wiring changes |

**Convention:** route handlers call module services; modules own Prisma writes; no Airtable writes.
