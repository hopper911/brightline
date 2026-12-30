# Day 8 — Change register

| Area | Change |
| --- | --- |
| Schema | `StudioAiExecution` + enums |
| Module | `lib/modules/studio-ai/*` |
| Config | `STUDIO_OS_AI_*` via `loadStudioAiConfig` / `server-config` |
| API | `/api/admin/studio-leads/[id]/ai` |
| UI | `ai-assist-panel.tsx` on lead detail |
| Tests | unit + eval + day08 DB; `test:studio-os:ai-eval` |
| Docs | Day 8 set + DAY-09 stub |

**Not changed:** production DB/storage, Stripe, Lenis admin scroll, Google Sheet formulas, public nav.
