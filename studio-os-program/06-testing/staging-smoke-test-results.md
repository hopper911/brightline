# Staging smoke test results — Day 12

**Remote Vercel staging deployment:** NOT EXECUTED (no authorization).

## Local production-build smoke (`next start` on 127.0.0.1:3012)

| Check | Result |
| --- | --- |
| App responds | Pass |
| `GET /contact` | **200** |
| `GET /api/studio-os/health` (before proxy fix) | Fail 401 — `/api/studio` prefix collision |
| Proxy fix applied | Yes (`proxy.ts` segment boundaries) |
| Rebuild after fix | **Pass** |
| `GET /api/studio-os/health` (after fix) | **200** `{"ok":true,"checks":{"app":"ok","database":"ok",...}}` |
| `GET /api/admin/studio-os/health` unauthenticated | **401** (expected) |
| Production writes | None |

## Hosted staging

Blocked pending: commit authorization, push, Vercel preview env isolation, optional bucket.
