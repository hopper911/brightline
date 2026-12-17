# Database implementation — Day 3

## Preserved (canonical reuse)

| Concept | Existing model |
| --- | --- |
| User / identity | `PlatformUser`, admin session |
| Lead | `StudioLead` (+ legacy `Lead`) |
| Client | `StudioClient` |
| Project | `StudioProject` |
| Asset | `StudioMedia` |
| Gallery | `StudioGallery` |
| Invoice | `StudioInvoice` |
| Audit | `PlatformAuditEvent` (+ specialized logs) |

## Added (schema only; not applied to any DB)

| Model | Purpose | Relations |
| --- | --- | --- |
| `DomainOutbox` | Transactional outbox | none (payload JSON) |
| `StudioMediaDerivative` | Derivative keys | → `StudioMedia` CASCADE |
| `StudioApproval` | Unified approvals | → `StudioProject` SET NULL |

## Constraints / indexes

- Outbox: status+nextAttemptAt, aggregate, correlationId  
- Derivative: unique (mediaId, kind), r2Key index  
- Approval: projectId+status, galleryId, packageId  

## Enum policy

Existing `LeadStatus`, `ProjectStatus`, `StudioInvoiceStatus`, `GalleryStatus` **unchanged**. Conceptual aliases live in `lib/shared/lifecycle/statuses.ts`.
