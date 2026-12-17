# Webhook security

## Outgoing

- HMAC-SHA256 over `{timestamp}.{eventId}.{rawBody}`
- Headers: `x-studio-os-signature`, `x-studio-os-timestamp`, `x-studio-os-event-id`
- Destination host allowlist (`STUDIO_OS_AUTOMATION_ALLOWED_WEBHOOK_HOSTS`)
- Blocks link-local / `.internal` hosts
- 8s timeout; no customer-supplied destination URLs

## Incoming verification helper

`verifyWebhookSignature` — missing headers, invalid/expired timestamp (±5 min), invalid signature (timing-safe), replay via seen event id set.

Unit coverage in `lib/modules/automation/contracts.test.ts`.
