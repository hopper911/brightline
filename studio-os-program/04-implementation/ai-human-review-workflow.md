# Human review workflow

```mermaid
flowchart LR
  exec[SUCCEEDED_execution] --> ui[Lead_AI_panel]
  ui -->|accept_allowlist| apply[applyAcceptedFields]
  ui -->|edit| validate[Zod_then_apply]
  ui -->|reject| reject[REJECTED_audit]
  apply --> lead[Lead_fields_only]
  apply --> prefill[Onboarding_prefill_state]
```

**Allowlist:** `serviceType`, `notesAppend`, `projectTitle`, `location`, `workflowTemplate`  

Never mutates `LeadStatus`. Conversion remains Day 5 human path.
