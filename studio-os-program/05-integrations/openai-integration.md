# OpenAI integration (Studio OS Day 8)

- Package: existing `openai` ^4.104.0  
- Client: `lib/ai/runtime.ts` (`createOpenAiClient`, `runChatCompletion`)  
- Studio adapter: `lib/modules/studio-ai/providers/openai.ts` (lazy-loaded)  

Live calls require `STUDIO_OS_AI_ENABLED=1`, `STUDIO_OS_AI_PROVIDER=openai`, `STUDIO_OS_AI_ALLOW_LIVE_DEV=1`, and `OPENAI_API_KEY`. Day 8 verification used **mock only**.
