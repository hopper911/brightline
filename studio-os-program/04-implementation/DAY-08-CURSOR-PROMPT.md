# DAY-08 CURSOR EXECUTION PROMPT — Applied AI & Intelligent Business Workflows

**Project:** FDE-SO-001  
**Status:** ACTIVE IMPLEMENTATION SPEC (supersedes Day 7 stub)  
**Depends on:** Day 7 accepted (`DAY-07-IMPLEMENTATION-REPORT.md`)

---

## Historical note

Previous content was a stub describing offline/gated AI qualification helpers only. Day 8 expands to inquiry analysis, qualification assistance, and project brief generation with human-in-the-loop review. Stub non-goals remain: no auto-qualify/convert, no unattended paid AI spend, no production writes.

---

## Objective

Integrate reliable AI into Studio OS CRM for:

1. Intelligent inquiry analysis  
2. Qualification assistance (recommendations only)  
3. Project brief generation (proposals only)

Mock-first; live OpenAI gated. Human review required before any CRM field apply.

## Hard constraints

- `studio-os-dev` (`ep-snowy-smoke-awnivpd8`) only  
- Reuse existing `openai` package; no LangChain/vector DBs  
- AI disabled by default; mock in development  
- Never auto QUALIFIED/WON/convert; never authorize finance  
- Preserve CSRF, MIME, truth locks, ADR-011  
- No commit/push/deploy unless asked  
- Do not begin Day 9

## Module

`brightline/lib/modules/studio-ai/` + additive `StudioAiExecution` model.

## Env (document values; never log secrets)

| Variable | Default |
| --- | --- |
| `STUDIO_OS_AI_ENABLED` | off |
| `STUDIO_OS_AI_PROVIDER` | `mock` \| `openai` \| `disabled` |
| `STUDIO_OS_AI_MODEL` | from `OPENAI_MODEL` or configured |
| `STUDIO_OS_AI_MAX_OUTPUT_TOKENS` | capped |
| `STUDIO_OS_AI_TIMEOUT_MS` | capped |
| `STUDIO_OS_AI_MAX_REQUESTS_PER_DAY` | budget |
| `STUDIO_OS_AI_ALLOW_LIVE_DEV` | required for live |
| `OPENAI_API_KEY` | server-side only |

## Completion statuses

1. AI application · 2. Mock provider · 3. DB · 4. Human review · 5. Live adapter (calls blocked) · 6. Live eval (blocked) · 7. Browser (likely blocked)
