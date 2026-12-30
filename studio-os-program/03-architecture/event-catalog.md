# Business event catalog & automation architecture

## Pattern

- **In-process** publish after successful DB commit when consumers are internal.  
- **Transactional outbox** (`DomainOutbox`) when notifying n8n/Airtable/email to keep state+event consistent.  
- **No** dedicated message broker in this sprint.

```mermaid
flowchart LR
  Service[Domain_service]
  Neon[(Neon)]
  Outbox[DomainOutbox]
  Worker[Outbox_dispatcher_cron]
  Handlers[In_process_handlers]
  N8N[n8n_adapter]
  Service --> Neon
  Service --> Outbox
  Service --> Handlers
  Worker --> Outbox
  Worker --> N8N
  Worker --> Handlers
```

## Events

| Event ID | Trigger | Producer | Consumers | Payload (min) | Correlation | Schema ver | Idempotency | Retry | Failure | Audit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| lead.created | Lead insert | CRM | Automation, AI optional, BI | leadId, emailHash | uuid | 1 | leadId | 3x exp | DEAD+notify | yes |
| lead.qualified | Status QUALIFIED | CRM | Onboarding notify | leadId | uuid | 1 | leadId+status | 3 | DEAD | yes |
| client.created | Client insert | Onboarding | Projects, Automation | clientId | uuid | 1 | clientId | 3 | DEAD | yes |
| project.created | Project insert | Projects | Automation, AI | projectId | uuid | 1 | projectId | 3 | DEAD | yes |
| project.scheduled | Schedule upsert | Projects | Notify | projectId, startsAt | uuid | 1 | eventId | 3 | DEAD | yes |
| asset.uploaded | Media AVAILABLE | DAM | Projects, Automation | mediaId, r2Key | uuid | 1 | r2Key | 5 | DEAD | yes |
| gallery.published | Gallery live | ClientExp | Notify client | galleryId | uuid | 1 | galleryId | 3 | DEAD | yes |
| approval.requested | Share review | ClientExp | Notify | galleryId | uuid | 1 | galleryId+ver | 3 | DEAD | yes |
| approval.completed | Selections done | ClientExp | Delivery, Projects | galleryId, status | uuid | 1 | approvalId | 3 | DEAD | yes |
| delivery.completed | Package ready | ClientExp | Finance optional, Notify | packageId | uuid | 1 | packageId | 3 | DEAD | yes |
| invoice.created | Invoice SENT | Finance | Notify | invoiceId | uuid | 1 | invoiceId | 3 | DEAD | yes |
| payment.recorded | Stripe success | Finance | Projects, BI, Notify | paymentId, invoiceId | uuid | 1 | stripeEventId | 5 | DEAD | yes |

## Consistency rule

Important business state changes that must emit external side effects: write aggregate + outbox row in **one transaction**; dispatcher is at-least-once; handlers must be idempotent.

## n8n role

n8n orchestrates **external** Airtable UX and HTTP calls into Studio OS REST. It must not be the system of record for project status once Neon SoT is adopted.
