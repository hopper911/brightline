# AI configuration guide

| Variable | Purpose | Default |
| --- | --- | --- |
| `STUDIO_OS_AI_ENABLED` | Master switch | off |
| `STUDIO_OS_AI_PROVIDER` | `mock` \| `openai` \| `disabled` | mock when enabled |
| `STUDIO_OS_AI_MODEL` | Model id | `OPENAI_MODEL` or `gpt-4o-mini` |
| `STUDIO_OS_AI_MAX_OUTPUT_TOKENS` | Cap | 2048 |
| `STUDIO_OS_AI_TIMEOUT_MS` | Timeout | 30000 |
| `STUDIO_OS_AI_MAX_REQUESTS_PER_DAY` | Budget | 50 |
| `STUDIO_OS_AI_ALLOW_LIVE_DEV` | Live gate | off |
| `STUDIO_OS_AI_MAX_INPUT_CHARS` | Input cap | 12000 |
| `STUDIO_OS_AI_INPUT_TOKEN_PRICE_USD` | Optional cost | unset → cost N/A |
| `STUDIO_OS_AI_OUTPUT_TOKEN_PRICE_USD` | Optional cost | unset → cost N/A |
| `OPENAI_API_KEY` | Server-only | optional |

Missing AI config must not break CRM imports.
