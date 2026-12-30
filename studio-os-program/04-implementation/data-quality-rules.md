# Data quality rules

Read-only checks in `lib/modules/analytics/data-quality.ts`.

| Rule ID | Severity when hit | Entity |
| --- | --- | --- |
| crm.won_missing_conversion_links | critical | StudioLead |
| assets.ready_missing_derivatives | warning | StudioMedia |
| collab.orphan_galleries | critical | StudioGallery |
| finance.test_invoice_inventory | info | StudioInvoice |
| finance.inconsistent_balances | warning | StudioInvoice |
| automation.stale_processing_leases | warning | DomainOutbox |
| automation.failed_missing_error_category | warning | StudioAutomationRun |
| automation.pending_older_than_24h | warning | DomainOutbox |
| ai.succeeded_missing_result | warning | StudioAiExecution |
| ai.reviewed_missing_metadata | warning | StudioAiExecution |

No automatic repair. Findings feed Day 11 reliability work.
