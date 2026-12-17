# Inquiry integration — Bright Line → Studio OS

## Mechanism

**Same application boundary** (Next.js modular monolith). No cross-app HTTP credentials.

```mermaid
sequenceDiagram
  participant Browser
  participant ContactAPI as POST /api/contact
  participant ContactSvc as lib/services/contact
  participant CRM as CrmService
  participant DB as Neon StudioLead

  Browser->>ContactAPI: JSON + Idempotency-Key
  ContactAPI->>ContactAPI: CSRF, rate limit, Zod
  ContactAPI->>ContactSvc: createInquiry
  ContactSvc->>CRM: createLeadFromPublicInquiry
  CRM->>DB: create / idempotent hit
  CRM->>DB: activity (StudioNotification)
  ContactSvc->>ContactSvc: legacy Inquiry (best effort)
  ContactAPI-->>Browser: ok (no lead id exposed)
```

## Success contract

Customer confirmation is returned **only after** StudioLead persistence is confirmed. Legacy Inquiry failure is logged and does not fail the request.

## Client protections

- Double-submit guard (`inFlightRef`)
- Idempotency-Key reused until success
- Honeypot field
- Rate limit scope `contact` (8 / 15 min)

## Public response shape

```json
{ "ok": true, "created": true, "correlationId": "…" }
```

Internal `leadId` is **not** returned to anonymous clients.
