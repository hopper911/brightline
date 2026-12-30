# Acceptance criteria — MVP flagship

## SO-001 must pass (preview / synthetic)

1. Contact creates `StudioLead` with status NEW.  
2. Staff qualifies lead → QUALIFIED.  
3. Convert creates `StudioClient` linked to lead.  
4. Create `StudioProject` in DRAFT→ACTIVE.  
5. Attach ≥1 `StudioMedia` (fixture/R2 test prefix).  
6. Publish `StudioGallery`; client token opens gallery.  
7. Client selection persists.  
8. `DeliveryPackage` downloadable under rate limits.  
9. `StudioInvoice` $2500 (test mode) → Stripe test pay → PAID.  
10. Audit/correlation present on critical steps.  

## Explicitly not required for MVP

- Airtable parity  
- Desktop Studio OS  
- Multi-tenant SaaS  
- Live OpenAI in CI  
- Full BI dashboards  
- Legacy Gallery feature parity  

## Definition of done (engineering)

See `engineering-standards.md`. Criteria above + tests in RTM + no production secret exposure.
