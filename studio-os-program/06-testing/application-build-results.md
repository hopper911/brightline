# Application build results — Day 12

| Field | Value |
| --- | --- |
| Workspace | `/tmp/studio-os-day12-build` |
| Command | `npx next build --webpack` |
| Next.js | 16.4.6 |
| Result | **SUCCESS** |
| Notes | “Skipping validation of types”; compiled successfully; static + dynamic routes generated |
| DB during build | studio-os-dev URLs present in env; no production endpoint |
| Second build | Triggered after `proxy.ts` studio-os health fix |

Lint: `npm run lint` → 0 errors, 92 warnings.
