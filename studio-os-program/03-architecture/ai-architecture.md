# Applied AI architecture

**Priority:** structured project brief / editorial copy generation with human approval.  
**Out of MVP:** autonomous lead qualification that mutates CRM without review; payment/contract autonomy (**forbidden**).

## Pipeline

```mermaid
flowchart TD
  A[Validated_inquiry_or_brief] --> B[Strip_unnecessary_PII]
  B --> C[Build_structured_prompt]
  C --> D[OpenAI_request]
  D --> E[Zod_validate_JSON]
  E --> F[Store_proposal_AiInvocation]
  F --> G[Human_review_UI]
  G -->|approve| H[Write_authorized_fields]
  G -->|correct| I[Edit_then_approve]
  G -->|reject| J[Discard_keep_audit]
  H --> K[Log_metadata_cost_tokens]
```

## Controls

| Topic | Rule |
| --- | --- |
| Model selection | Prefer configured `OPENAI_MODEL`; change via env; document cost tier |
| Prompt management | Versioned prompts in `lib/ai` (existing project copy prompt) |
| Output schema | Zod; reject on fail |
| Human approval | Required before StudioProject/Lead field writes |
| Confidence | If validator fails → human-only path |
| Errors/retries | Max 2 model retries; then fail soft |
| Cost | Cap tokens per request; log usage on AiInvocation |
| Privacy | Hash/redact emails/phones in prompts where possible; never log full secrets |
| Eval | Synthetic fixtures only (SO-001 style); no real customer dumps |
| Logging | model, latency, token estimates, correlationId — no raw PII dumps |

## Forbidden autonomous actions

- Authorize payments  
- Change contractual terms / signed docs  
- Publish to public site without human publish action  
- Delete client assets  

## Evaluation strategy

1. Golden JSON fixtures for copy fields.  
2. Schema validation unit tests.  
3. Manual spot-check brand voice against `PROJECT_COPY_SYSTEM_PROMPT`.  
4. No live AI calls on Day 2.
