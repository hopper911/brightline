# Flagship business workflow (SO-001 aligned)

## End-to-end path

Customer inquiry → Lead qualification → Client onboarding → Project creation → Scheduling → Production → Asset ingestion → Client review → Approval → Delivery → Invoicing → Payment tracking → Reporting

```mermaid
stateDiagram-v2
  [*] --> Inquiry
  Inquiry --> Qualified: staff_qualifies
  Inquiry --> Declined: staff_declines
  Qualified --> ClientCreated
  ClientCreated --> ProjectActive
  ProjectActive --> Scheduled
  Scheduled --> Produced
  Produced --> AssetsReady
  AssetsReady --> InReview
  InReview --> Approved
  Approved --> Delivered
  Delivered --> Invoiced
  Invoiced --> Paid
  Paid --> Reported
  Declined --> [*]
  Reported --> [*]
```

## Stage specifications

| Stage | Trigger | Preconditions | Module | Required data | Rules | Result | Failure | Recovery | Audit | Acceptance test |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inquiry | Contact submit | Turnstile OK | CRM | name, email, message | Rate limit | StudioLead NEW | Spam | Quarantine | lead.created | Contact creates lead |
| Qualify | Staff action | Lead exists | CRM | decision | Human only | QUALIFIED/DECLINED | Wrong bucket | Reopen | status change | Transition enforced |
| Onboard | Convert | QUALIFIED | Onboarding | client fields | Unique email soft | StudioClient | Dup client | Merge tool later | client.created | Client row exists |
| Project | Create | Client exists | Projects | title, pillar | Status DRAFT | StudioProject | Missing client | Block | project.created | Project linked |
| Schedule | Set event | Project | Projects | startsAt | No overlap warn | ScheduleEvent | Conflict | Reschedule | project.scheduled | Event visible |
| Production | Offline shoot | Scheduled | — | — | Outside system | Capture done | Missed shots | Reshoot | manual note | Manual |
| Ingest | Watcher sees files | Export on disk | DAM | files | MIME OK | R2+StudioMedia | Watcher down | Restart agent | asset.uploaded | Media rows |
| Review | Publish gallery | Media attached | ClientExp | gallery | Token issued | Gallery live | Bad token | Rotate | gallery.published | Client opens |
| Approval | Client selects | Gallery open | ClientExp | selections | Min count rule optional | APPROVED | Abandon | Reminder | approval.completed | Selections saved |
| Delivery | Package create | Approved | ClientExp | assets | Expiry set | Package URL | R2 miss | Rebuild | delivery.completed | Download works |
| Invoice | Staff/auto | Delivered or deposit policy | Finance | lines $2500 SO-001 | Stripe test | Invoice | Stripe down | Retry | invoice.created | Invoice row |
| Payment | Webhook | Invoice | Finance | intent | Idempotent | PAID | Dup event | Dedupe | payment.recorded | Status paid |
| Report | Snapshot job | Paid | BI | metrics defs | No fake $ | Snapshot | Missing data | Skip | — | Snapshot optional |

## MVP flagship (mandatory)

Inquiry → qualify → client → project → ingest/attach → StudioGallery → approve → DeliveryPackage → StudioInvoice → Stripe test payment.

Deferred: advanced BI, Airtable dual-write, standalone UI, autonomous AI qualification.
