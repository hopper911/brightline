# Technology inventory

Versions: **declared** from `brightline/package.json`; **resolved** from `brightline/package-lock.json` where noted.

| Technology | Classification | Version | Purpose | Repository | Business capability | Config / deps | Integration risks | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Next.js | Verified existing | resolved 16.3.3 (declared ^16.2.12; root override mentions 16.4.6) | App Router SSR/API | brightline | Full product surface | `next.config`, proxy.ts | Version drift root vs lock | **Reuse** — pin intentionally |
| React | Verified existing | 19.2.3 | UI | brightline | All portals | — | — | Reuse |
| TypeScript | Verified existing | ^5 | Types | brightline | Safety | tsconfig | — | Reuse |
| Tailwind CSS | Verified existing | ^4.1.18 | Styling | brightline | UI | globals.css | — | Reuse |
| Prisma | Verified existing | 5.22.0 | ORM | brightline | Data access | schema.prisma | Migrate-on-deploy in CI | Reuse |
| Neon PostgreSQL | Verified existing | via DATABASE_URL | Primary DB | brightline | SoT for app data | DATABASE_URL, DIRECT_URL | Branching not audited live | Reuse |
| Cloudflare R2 | Verified existing | S3 API | Object storage | brightline + tools | Media DAM | R2_*, MIROTECH_R2_* | Dual vaults; Hobby transfer | Reuse |
| Vercel | Verified existing | — | Hosting | brightline | Prod/preview | vercel.json | Hobby Fast Origin Transfer | Reuse |
| GitHub Actions | Verified existing | workflows present | CI/CD | brightline/.github | Quality + deploy | ci/deploy/prod-migrate | deploy.yml migrates on main | Reuse with caution |
| Lightroom workflow | Verified existing | Classic + disk export | Capture→export | docs + tools | Production ingest | Watch folders | Operator-dependent | Reuse |
| Sharp | Verified existing | 0.35.4 | Image processing | brightline + tools | WebP/thumbs | — | CPU local | Reuse |
| OpenAI API | Verified existing | 4.104.0 | AI copy / assists | brightline lib/ai | Applied AI | OPENAI_API_KEY | Cost/quality | Reuse + human gate |
| n8n | Verified existing (artifacts) | workflow JSON | Automation | ops/n8n | Studio publish pipeline | Bearer secrets | Hosted n8n [Blocked] live check | Reuse adapters |
| Stripe | Verified existing | 22.6.0 | Payments | brightline | Invoicing | STRIPE_* | Webhook reliability | Reuse |
| Resend | Verified existing | 6.24.0 | Transactional email | brightline | Contact/notify | RESEND_* | — | Reuse |
| SMTP/IMAP (nodemailer/imapflow) | Verified existing | deps present | Studio email | brightline | Inbox/CRM email | STUDIO_OS_SMTP/IMAP_* | Credential sprawl | Reuse |
| next-auth | Referenced but unverified / stub | 4.24.15 | Compatibility stub | lib/auth.ts | — | Credentials always null | Misleading dependency | Potentially obsolete |
| Vitest | Verified existing | 3.2.7 | Unit tests | brightline | QA | ~300 test files | — | Reuse |
| Playwright | Verified existing | 1.62.1 | E2E | brightline/e2e | QA | 1 spec file | Needs local/CI DB | Reuse expand |
| Sentry | Verified existing | 10.72.0 | Monitoring | brightline | Reliability | instrumentation | — | Reuse |
| Google Sheets / Apps Script | Verified existing | doPost.gs + tools | Media ingest ledger | tools | Upload tracking | Sheet webhook | Formula clobber | Reuse carefully |
| Airtable | Verified existing (docs/ops) | CSV templates | Ops SoT (documented) | docs/ops | Project CRM | External | Dual SoT vs Neon | Adapter; decide SoT |
| Canva OAuth | Verified existing | code present | Design integration | lib/canva | Creative ops | CANVA_* | Scope creep | Keep optional |
| fal.ai | Referenced | FAL_KEY in env | AI media | lib/ai | Generative media | FAL_KEY | Cost | Optional |
| Turnstile | Verified existing | env | Bot protection | contact | Lead quality | TURNSTILE_* | — | Reuse |
| Calendly | Referenced | public URL env | Scheduling | env | Booking | NEXT_PUBLIC_CALENDLY_URL | Not deep API | Light reuse |
| Lenis | Verified existing | 1.3.x | Smooth scroll | providers | Public UX | disabled on operator routes | Nested scroll risk | Keep locked pattern |
| Docker compose | Referenced (standalone) | — | Local Studio OS | studio-os-standalone | Dev | docker-compose.yml | Divergent from prod | Evaluate retire |
| Netlify | Not present | — | — | — | — | no netlify.toml under brightline | — | Not present |

## Node engine mismatch

| Item | Value | Class |
| --- | --- | --- |
| package engines | `24.x` | Fact |
| Local Day 1 shell | `v22.22.0` | Fact |
| Risk | CI/prod vs laptop drift | Medium |
