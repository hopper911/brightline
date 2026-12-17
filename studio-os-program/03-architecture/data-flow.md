# Data flow architecture

## Diagram 3 — data flow

```mermaid
flowchart LR
  Inquiry[Inquiry] --> Lead[StudioLead]
  Lead --> ClientRec[StudioClient]
  ClientRec --> Project[StudioProject]
  Project --> Shoot[Shoot_offline]
  Shoot --> Export[Lightroom_export]
  Export --> Watcher[Watcher_Sharp]
  Watcher --> R2[(R2_object)]
  Watcher --> Sheet[(Sheet_row)]
  R2 --> MediaRow[StudioMedia]
  MediaRow --> Gallery[StudioGallery]
  Gallery --> Select[Selections]
  Select --> Package[DeliveryPackage]
  Package --> Invoice[StudioInvoice]
  Invoice --> Pay[Stripe_Payment]
  Pay --> Report[AnalyticsSnapshot]
  Project -->|optional_n8n| Publish[Publish_Work_page]
```

## Notes

- Sheet rows are an **ingest ledger**, not project SoT.
- Publishing to public Work is a separate write to `StudioProject` published flags / related Work models.
- Stripe webhook updates payment/invoice status asynchronously.
