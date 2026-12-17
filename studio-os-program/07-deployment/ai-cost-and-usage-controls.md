# AI cost and usage controls

- Daily execution count budget (`STUDIO_OS_AI_MAX_REQUESTS_PER_DAY`)  
- Timeout + max output tokens  
- Token fields persisted on `StudioAiExecution`  
- `costEstimateUsd` only when price env vars set — **never invent provider list prices**  
- Bounded retry: failed only; not auth/live_blocked  
- Live requests require explicit allow flag  

Ready for Day 10 BI aggregation on execution rows.
