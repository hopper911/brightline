# Analytics API contracts

All routes require admin authentication. Client actors receive AUTHORIZATION errors from the service layer.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/admin/studio-analytics` | Executive + delivery + data quality bundle |
| GET | `/api/admin/studio-analytics/{domain}` | crm · projects · assets · delivery · finance · ai · automation · data-quality |
| POST | `/api/admin/studio-analytics/export` | CSV export (CSRF protected) |

## Query params

- `preset`: last_7_days · last_30_days · last_90_days · current_month · current_quarter · current_year · custom
- `start` / `end`: ISO datetimes for custom (max 366 days)
- `includeTestInvoices=1`: opt-in only; still labeled demonstration

Responses include `banner.demonstrationData: true`.
