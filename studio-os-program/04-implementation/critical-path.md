# Critical path — Days 3–12 (MVP)

```mermaid
flowchart LR
  Signoff[BL_D2_001_owner_signoff] --> Gate[BL_P0_001_migrate_gate]
  Gate --> Schema[BL_D3_001_additive_schema_preview]
  Schema --> Facades[BL_D3_002_module_facades]
  Facades --> CRM[Day4_CRM]
  CRM --> Onboard[Day5_Onboarding_Projects]
  Onboard --> DAM[Day6_DAM_attach]
  DAM --> Client[Day7_Gallery_Delivery_Invoice]
  Client --> AI[Day8_AI_approve]
  AI --> Auto[Day9_Outbox_n8n]
  Auto --> Sec[Day11_Authz_harden]
  Sec --> QA[Day12_SO001_e2e]
```

## Minimum viable flagship workflow

Inquiry → StudioLead → StudioClient → StudioProject → StudioMedia attach → StudioGallery → DeliveryPackage → StudioInvoice → Stripe test payment.

## Parallelizable after façades

- Watcher runbook (ops)  
- Authz test expansion  
- Case study evidence capture (screenshots manual)
