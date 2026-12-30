# Retry and recovery

## Classification

| Category | Retry? |
| --- | --- |
| Transient / network / timeout | Yes |
| Rate limit / provider error | Yes (bounded) |
| Invalid payload / auth / permanent business rule | No → DEAD_LETTER |

## Policy

- Capped exponential backoff with jitter (`engine.ts` `backoffMs`)
- `maxAttempts` per workflow (registry)
- Expired `leaseUntil` allows reclaim of interrupted PROCESSING
- Manual retry via admin API for FAILED / RETRY_SCHEDULED / DEAD_LETTER
- Infinite loops prevented by attempt caps + idempotency keys
