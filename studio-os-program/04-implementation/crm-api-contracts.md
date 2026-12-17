# CRM API contracts — Day 4 (as implemented)

## Public

### `POST /api/contact`

| | |
| --- | --- |
| Auth | None (public) |
| CSRF | `rejectCrossSiteMutation` |
| Rate limit | 8 / 15 min / IP |
| Body | `contactSchema` |
| Headers | Optional `Idempotency-Key` |
| Success | `{ ok, created, correlationId }` |
| Failures | 422 validation, 429, 403 origin, 500 |

Does **not** expose notes, activities, or lead ids.

## Admin (cookie session via `authorizeAdminRequest`)

### `GET /api/admin/studio-leads`

Query: `q`, `status`, `followUpOverdue=true`, `summary=true`  
Returns leads or `{ counts }` summary.

### `POST /api/admin/studio-leads`

Creates via `CrmService.createLead` + activity. CSRF required.

### `GET /api/admin/studio-leads/:id`

Returns `{ lead, activities, allowedNextStatuses }`.

### `PATCH /api/admin/studio-leads/:id`

| Field | Behavior |
| --- | --- |
| `status` | Lifecycle-enforced via `updateLeadStatus` |
| `followUpDate` | `setFollowUpDate` |
| `appendNote` | `addLeadNote` |
| other fields | Direct update + `lead.updated` activity |

CSRF required. Unauthorized → 401.

### `POST /api/admin/studio-leads/:id/convert`

Existing Day-5-oriented convert (preserved). UI gates on `QUALIFIED`.
