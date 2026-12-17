# API and application contracts

> **Day 4 update:** Implemented CRM surfaces are documented in `04-implementation/crm-api-contracts.md` (`POST /api/contact` → StudioLead; admin `/api/admin/studio-leads*`). Prefer that file for current request/response shapes.

## Communication rules

| Need | Mechanism |
| --- | --- |
| UI → domain in same app | Domain service / server action |
| n8n / external automation | REST `/api/projects/*` (+ future CRM hooks) |
| Stripe | Webhook REST |
| Cron | REST `/api/cron/*` + `CRON_SECRET` |
| Client gallery | Token session APIs |
| Module ↔ module | **Direct TypeScript services only** |

## Flagship contract catalog

### Internal services (TypeScript)

```ts
// shared/contracts examples — documentation only
export type CreateLeadInput = {
  name: string;
  email: string;
  message: string;
  source?: string;
  correlationId: string;
};

export type CreateLeadResult = {
  leadId: string;
  status: "NEW";
};
```

```ts
// Zod example
import { z } from "zod";
export const CreateLeadSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email(),
  message: z.string().min(1).max(10000),
  source: z.string().max(100).optional(),
  correlationId: z.string().uuid(),
});
```

| Service | Purpose | Auth | Idempotency | Audit |
| --- | --- | --- | --- | --- |
| `CrmService.createLead` | Inquiry | public+Turnstile / admin | email+hash window | yes |
| `CrmService.qualifyLead` | Qualify | admin/studio | status version | yes |
| `OnboardingService.convertLead` | Client | admin/studio | leadId once | yes |
| `ProjectService.create` | Project | admin/studio/automation | client+title+day | yes |
| `ProjectService.transition` | Status | staff/automation | from→to guard | yes |
| `AssetService.attach` | Link media | staff | r2Key unique | yes |
| `GalleryService.publish` | Client review | staff | galleryId | yes |
| `DeliveryService.createPackage` | Finals | staff | project+version | yes |
| `FinanceService.createInvoice` | Bill | staff | project+kind | yes |
| `AiService.proposeCopy` | AI proposal | staff | request hash | yes |

### REST (external / edge)

| Endpoint | Method | Purpose | Auth | Request | Response | Errors | Rate limit | Idempotency |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/api/contact` | POST | Inquiry | Turnstile | contact fields | 200/ok | 400/429 | yes | soft |
| `/api/projects/create` | POST | Draft project | Bearer or admin | project JSON | project ids | 401/422 | yes | Idempotency-Key header (proposed) |
| `/api/projects/publish` | POST | Publish | Bearer/admin | id/slug | url | 401/409 | yes | status guard |
| `/api/projects/generate-copy` | POST | AI copy | Bearer/admin | brief | proposal JSON | 401/422 | yes | store proposal only |
| `/api/stripe/webhook` | POST | Payment events | Stripe signature | event | 200 | 400 | Stripe | event id |
| `/api/cron/followups` | POST/GET | Follow-ups | CRON_SECRET | — | summary | 401 | cron | run date |
| `/api/package/[token]/…` | GET | Delivery | token | — | assets | 401/410 | download RL | n/a |

### OpenAPI sketch (projects create)

```yaml
openapi: 3.0.3
info:
  title: Studio OS Automation API
  version: 0.1.0
paths:
  /api/projects/create:
    post:
      security:
        - bearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [title]
              properties:
                title: { type: string }
                clientName: { type: string }
                pillar: { type: string, enum: [arc, cam, cor] }
                correlationId: { type: string, format: uuid }
      responses:
        "200":
          description: Draft created
        "401":
          description: Unauthorized
        "422":
          description: Validation failed
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
```

Env secret **names** only: `AUTOMATION_API_SECRET`, `BL_INTERNAL_API_TOKEN`, `STRIPE_WEBHOOK_SECRET`, `CRON_SECRET`, `ADMIN_SESSION_SECRET`.
