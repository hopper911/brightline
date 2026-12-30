# Synthetic test data — SO-001

**Source:** `brightline/lib/modules/crm/fixtures/so-001.ts`

| Field | Value |
| --- | --- |
| Client | Example Architecture LLC |
| Contact | Jordan Example / jordan@example-architecture.test |
| Project | Commercial architecture photography |
| Category | architecture_real_estate |
| Value | USD 2500.00 |
| Deliverables | 25 edited photographs |
| Correlation ID | `00000000-0000-4000-8000-000000000001` |

## Rules

- Idempotent for unit tests (in-memory / mocked Prisma).  
- Do **not** run fixture writers against production.  
- No real photos, invoices, or Stripe charges.  
- Cleanup: N/A for mocked unit tests; for future preview DB use delete-by-correlationId.
