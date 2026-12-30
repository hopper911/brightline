# Automation configuration guide

## Development (safe defaults)

```bash
export STUDIO_OS_DEV_ENDPOINT_ID=ep-snowy-smoke-awnivpd8
export STUDIO_OS_AUTOMATION_ENABLED=1
export STUDIO_OS_AUTOMATION_EMAIL_MODE=mock
export STUDIO_OS_AUTOMATION_WEBHOOK_MODE=mock
export STUDIO_OS_AUTOMATION_N8N_MODE=mock
# optional for live local receiver only:
# export STUDIO_OS_AUTOMATION_WEBHOOK_SECRET=...
# export STUDIO_OS_AUTOMATION_ALLOWED_WEBHOOK_HOSTS=127.0.0.1,localhost
```

## Commands

```bash
npm run db:guard
npm run studio-os:automations -- --once --limit 20
npm run studio-os:automations -- --scan-follow-ups
npm run studio-os:automations -- --once --dry-run
```

## Production

Do **not** enable live email/n8n without explicit authorization. Prefer scheduling the bounded `--once` runner via approved infrastructure later — not an always-on worker in this sprint.
