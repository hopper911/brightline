# AI provider architecture (Day 8)

```mermaid
flowchart TD
  cfg[loadStudioAiConfig] --> resolve[resolveStudioAiProvider]
  resolve -->|disabled| dis[disabledProvider]
  resolve -->|mock| mock[mockProvider]
  resolve -->|openai_gated| oa[openaiProvider]
  oa --> runtime[lib/ai/runtime OpenAI]
```

| Provider | When |
| --- | --- |
| `disabled` | `STUDIO_OS_AI_ENABLED` off |
| `mock` | Enabled default / openai without live gate or key |
| `openai` | Enabled + `PROVIDER=openai` + `ALLOW_LIVE_DEV=1` + `OPENAI_API_KEY` |

No LangChain. OpenAI SDK reused from existing Brightline stack. CRM logic never imports provider SDK directly.
