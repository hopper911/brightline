# Application audit

**Primary app:** `/Users/kiril/Desktop/brightline/brightline`

## Business purpose

Production marketing site for BRIGHTLINE Photography plus private Mission Control (`/admin`), Studio OS CMS/ops (`/studio`), accountant portal, and client gallery/document access.

## Technology stack

Next.js App Router 16.3.3, React 19.2.3, Prisma 5.22 → Neon, R2 via AWS S3 SDK, Stripe, Resend/SMTP, OpenAI, Sentry, Vitest, Playwright.

## Architectural patterns

- App Router RSC + route handlers (`app/api/**/route.ts` — **304** handlers counted).
- Edge/request gate in `proxy.ts` (CSP nonce, CSRF for admin/studio/accountant/AI mutations, cookie gates).
- Domain libs under `lib/` (studio, platform, storage, ai, delivery, accountant).
- Executable “frozen truth” in `lib/truth/*`.
- Platform multi-tenant foundation models coexist with legacy Brightline admin cookie auth.

## Major modules

| Module | Path evidence | Notes |
| --- | --- | --- |
| Public marketing | `app/(site routes)`, Work, Galleries, Services | Brand-locked nav |
| Admin Mission Control | `app/admin/**` | Broad CMS + R2 tools |
| Studio | `app/studio/**` | Projects, media, finance, ops |
| Accountant | `app/accountant/**` | Finance portal |
| Client | `app/client/**` | Gallery + forms |
| Automation API | `app/api/projects/**` | n8n / Bearer |
| Media pipeline (sibling) | `../tools` | Watcher, sheet, R2 |
| Platform identity | `lib/platform/**` | Partial parallel to legacy admin |

## Shared components

Admin/studio UI components under `components/admin`, `components/studio`; public chrome under site components. [Fact] tree exists; deep component catalog deferred.

## External dependencies (runtime)

Neon, R2 (Brightline + Mirotech vaults), Stripe, Resend/SMTP/IMAP, OpenAI, optional fal, Canva, Turnstile, Calendly URL, n8n host, Google Sheet webhook.

## Incomplete / mock / stub

| Item | Evidence | Class |
| --- | --- | --- |
| next-auth Credentials provider returns null | `lib/auth.ts` (compatibility stub) | Fact |
| Google Sheets Studio sync placeholder throws | `lib/integrations/sheetsProvider.ts` | Fact |
| Airtable ↔ Neon auto-sync | Not implemented; dual tracks documented | Fact |
| Standalone Studio OS vs in-app `/studio` | Divergent Next 15 tree on Desktop | Fact |

## Technical debt highlights

- Dual data models: legacy Client/Project/Gallery vs Studio* vs Platform*.
- Dual operational SoT: Airtable vs Neon StudioProject.
- Auth dualism: admin HMAC cookie vs PlatformUser RBAC.
- Next version override vs lockfile drift.
- Local Node 22 vs engines 24.x.

## Production readiness limitations

- Vercel Hobby transfer budget constrains bulk R2-via-serverless ops.
- E2E coverage thin (1 Playwright spec inventoried).
- Live n8n/Airtable connectivity not verified Day 1 [Blocked].

## Light inventory — Desktop Studio OS

| Path | Finding |
| --- | --- |
| `studio-os-standalone` | package `brightline-studio-os`, Next ^15, vercel.json, docker-compose, DEPLOY.md; **not** nested git |
| `Studio 0S /brightline-studio-os` | Same package name; appears duplicate checkout |

**Recommendation:** treat as non-canonical UI experiment; consolidate into monorepo `/studio` unless owner mandates otherwise.
