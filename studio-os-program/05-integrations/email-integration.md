# Email integration (Day 9)

## Status

**Mock verified.** Live delivery **blocked**.

## Behavior

- Synthetic recipients only (`ops+synthetic@brightline.local`)
- Templates: new-inquiry, follow-up-reminder, invoice-status (+ onboarding/approval prepared in handlers)
- Idempotency keys prevent duplicate mock sends in-process
- Live mode returns `live_email_blocked_day09` without sending

## Future live authorization

Requires explicit approval, provider credentials, and allowlisted recipient policy — not enabled in this sprint day.
