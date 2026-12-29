# Dependency audit

`npm audit` on December 23, 2026, after the narrow upgrades. `npm audit fix --force` was not run.

## Before

71 findings: 7 critical, 36 high, 27 moderate, 1 low.

## Upgrades applied

| Package | From | To | Why |
| --- | --- | --- | --- |
| `next` | 16.3.3 | 16.4.6 | critical advisories affecting 16.0.0–16.4.4, including `next/og` |
| `eslint-config-next` | 16.2.12 | 16.4.6 | match Next |
| `@sentry/nextjs` | 10.72.0 | 10.78.2 | critical middleware bypass advisory, patched after 10.75.1 |
| `dompurify` | 3.4.14 | 3.5.2 | high sanitizer advisories |
| override `undici` | ^7.28.0 | ^7.30.5 | high |
| override `ip-address` | 10.5.0 | 10.7.8 | moderate, used under `imapflow` |
| override `ws` | (transitive 8.21.3) | ^8.23.4 | high |

## After

Full tree: 63 findings, 5 critical, 33 high, 24 moderate, 1 low.

Production tree (`npm audit --omit=dev`): 0 critical, 8 high, 5 moderate.

| Remaining production finding | Status | Why not upgraded |
| --- | --- | --- |
| `nodemailer` | OPEN | fix is a newer major than the pinned 9.x line; mail sends app-built content, not raw user messages |
| `zod` 3.x | OPEN | fix is Zod 4, a major rewrite |
| `mailparser` and its HTML parser chain | OPEN | reported fix is a downgrade to 0.6.2 |
| `archiver` 8 chain | OPEN | reported fix is a downgrade to 7.0.1 |
| `brace-expansion`, `source-map-js`, `glob`, `semver` | OPEN | transitive; no narrow direct upgrade identified |

Dev-only critical findings left in place: `vitest` / `tinypool` (fix is Vitest 5), `vite`, `cross-spawn`, `tar`. They are not in the production server bundle.

After the upgrades: `tsc` 0 errors, Vitest 866 passed, production build succeeded.
