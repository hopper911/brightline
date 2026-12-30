# Authorization matrix

| Actor | Can | Cannot |
| --- | --- | --- |
| Anonymous | Public pages | Admin pages, admin APIs, accountant portal, accounting downloads |
| Owner session | Admin and accounting, including archived clean documents | Download a file that is not clean for its current bytes; release quarantine by hand |
| Accountant | Records allowed by permissions and entity grants | Other entities; documents without `canDownloadDocuments`; export sections without the matching permission; quarantined or unscanned files |
| Accountant with no grants | Nothing unassigned | Unassigned records |
| Preview deployment | Reachable only with Vercel protection or the automation bypass | Public anonymous access |
| Production database runtime | DML as `brightline_app` | DDL; bypass row-level security |
| Migration role | `neondb_owner` | Not used by the running application |

Restricted mode remains in force: accountant invitations, direct accountant provisioning, and accountant uploads are refused. Verified on the preview: `POST /api/admin/accountant-access` returned 403 for an owner session.
