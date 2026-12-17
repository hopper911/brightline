# Digital production workflow (Bright Line)

```mermaid
flowchart LR
  Contact[Contact form] --> Lead[StudioLead]
  Lead --> Qualify[QUALIFIED]
  Qualify --> Convert[Client + Project + Tasks]
  Convert --> Export[Lightroom export]
  Export --> Ingest[studio-os:ingest]
  Ingest --> Ready[StudioMedia READY]
  Ready --> Day7[Gallery / approval / delivery — Day 7]
```

Day 6 stops at READY assets. Client selection and invoicing are Day 7+.
