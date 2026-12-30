# Day 12 change register

| Change | Path | Risk | Notes |
| --- | --- | --- | --- |
| Pin sharp 0.35.6 | `brightline/package.json`, root `overrides.zod`/`sharp` | Low | Security |
| Zod override 3.24.4 | root `package.json` | Low | Avoid accidental Zod 4 |
| Dashboard TEST filter (notes) | `lib/dashboard-metrics.ts` | Low | Fix invalid `isTest` column |
| Prisma JSON casts | activity/delivery modules | Low | tsc |
| Asset media typing | `assets/service.ts` | Low | tsc |
| AI config test casts | `studio-ai/config.test.ts` | Low | tsc |
| Proxy prefix fix | `proxy.ts` | **Med** | `/api/studio-os` was blocked as `/api/studio*` |
| Playwright auth script | `scripts/studio-os-playwright-auth-state.mjs` | Low | gitignored output |
| Day 12 docs | `studio-os-program/**` | None | |

No commits. Production unchanged.
