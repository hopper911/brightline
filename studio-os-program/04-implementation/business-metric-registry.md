# Business metric registry

Canonical definitions: `brightline/lib/modules/analytics/metric-registry.ts`.

## Rules

- Unknown ≠ zero unless zero is correct; use **N/A**
- Cohort conversion uses creation-window denominator, not period conversions
- `updatedAt` is never a substitute for first-response timestamps
- TEST invoices never labeled collected revenue
- Mock AI latency never blended with live
- One outbox event may yield many automation runs

## Catalog (selected)

| ID | Display | Empty |
| --- | --- | --- |
| crm.leads_created | New leads (cohort) | zero |
| crm.cohort_conversion_rate | Cohort conversion rate | na |
| ops.task_completion_rate | Task completion rate | na |
| finance.business_revenue | Recorded business payments | zero |
| finance.issued_test_total | Issued TEST invoice total | zero |
| automation.success_rate | Automation success rate | na |
