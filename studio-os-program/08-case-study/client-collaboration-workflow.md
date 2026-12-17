# Case study — Client collaboration workflow

Brightline Studio OS Day 7 closes the loop from proof-ready assets to client-facing selection and secure local delivery without touching production storage or payment rails.

Operators publish a `StudioGallery` from READY media, share an access code, and collect selections into an idempotent `StudioApproval`. Approved selections become a `StudioDeliveryPackage` streamed from private local keys. Finance stops at a watermarked TEST invoice draft—demonstrating money math and lifecycle status without Stripe.

Evidence: Day 7 DB chain on `ep-snowy-smoke-awnivpd8`; unit gates for authz and project prerequisites; cloud delivery explicitly deferred pending `studio-os-dev-assets`.
