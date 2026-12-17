# n8n integration

## Status

**Templates only — inactive.** Live n8n **not verified**.

## Flow (conceptual)

```mermaid
flowchart LR
  E[Studio OS event] --> R[Automation run]
  R --> S[Signed webhook]
  S --> N[n8n webhook node]
  N --> M[Mock / disabled external action]
  M --> OK[Correlation response]
```

## Templates

| File | Purpose |
| --- | --- |
| `n8n-workflows/new-lead.json` | New inquiry |
| `n8n-workflows/follow-up-reminder.json` | Follow-up |
| `n8n-workflows/client-approval.json` | Gallery approved (no auto delivery) |

Do not activate without separate authorization. Local verification uses mock adapter or an allowlisted local HTTP receiver — distinct from live n8n execution.
