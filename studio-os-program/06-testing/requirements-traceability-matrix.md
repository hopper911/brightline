# Requirements traceability matrix

| Req ID | Requirement | Technical implementation | Acceptance criteria | Test case |
| --- | --- | --- | --- | --- |
| BR-01 | Unified CRM | StudioLead canonical + CrmService | Inquiry→lead; no silent dual-write | TC-CRM-01 |
| BR-02 | Project status machine | ProjectService.transition | Illegal transitions 422 | TC-PRJ-01 |
| BR-03 | Reliable ingest | tools watcher + StudioMedia | MIME reject; key registered | TC-DAM-01 |
| BR-04 | Client gallery+delivery | StudioGallery + DeliveryPackage | Token isolation; package expiry | TC-CLI-01 |
| BR-05 | Invoicing | StudioInvoice + Stripe webhook | Idempotent PAID | TC-FIN-01 |
| BR-06 | AI with oversight | AiService propose→approve | No write without approve | TC-AI-01 |
| BR-07 | Automation without dual SoT | Outbox + n8n adapter | Neon status authoritative | TC-AUT-01 |
| BR-08 | Security baseline | truth + proxy | CSRF/MIME/SSRF tests | TC-SEC-01 |
| NFR-01 | Migrate gate | workflows | main deploy no migrate | TC-REL-01 |
| NFR-02 | Traceability | audit + correlationId | transition audited | TC-AUD-01 |
