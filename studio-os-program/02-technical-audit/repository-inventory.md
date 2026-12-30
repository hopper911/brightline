# Repository inventory

## Summary table

| Repository / tree | Purpose | Stack | Database | Deployment | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `/Users/kiril/Desktop/brightline` (brightline-root) | npm workspaces wrapper | Node workspaces | N/A | Vercel root `vercel.json` → `brightline/.next` | Active wrapper | `package.json` workspaces |
| `/Users/kiril/Desktop/brightline/brightline` | Production photography site + Mission Control + Studio | Next 16.3.3, React 19.2.3, Prisma 5.22 | Neon Postgres | Vercel project `brightline` | Production | `.git`, `package-lock.json`, `.vercel/project.json` |
| `/Users/kiril/Desktop/brightline/tools` | Lightroom watcher, R2, Sheet pipeline | Node ESM, AWS SDK, sharp, googleapis | Sheet (external) | Local / LaunchAgent | Active ops tooling | `tools/package.json` |
| `/Users/kiril/Desktop/brightline/docs` | Operator + Studio OS docs | Markdown | N/A | N/A | Active | `docs/studio-os/*` |
| `/Users/kiril/Desktop/brightline/ops` | Airtable templates + n8n workflows | JSON/CSV | Airtable | External n8n host | Import packs | `ops/n8n/*.json` |
| `/Users/kiril/Desktop/studio-os-standalone` | Standalone Studio OS UI | Next ^15 | Unknown/local | Vercel project `studio-os` (light) | Parallel / ungit | package.json name `brightline-studio-os` |
| `/Users/kiril/Desktop/Studio 0S /brightline-studio-os` | Duplicate Studio OS UI | Next ^15 | Unknown | vercel.json present | Parallel / ungit | same package name |

## Nested git detail (canonical app)

| Field | Value |
| --- | --- |
| Absolute path | `/Users/kiril/Desktop/brightline/brightline` |
| Branch | `architecture/platform-foundation` |
| Latest commit | `151e62b` — Add image blocks to journal article templates |
| Uncommitted (start) | `?? AGENTS.md` |
| Application type | Full-stack Next.js App Router SaaS-style business site |
| Development status | Mature production + evolving platform/Studio layers |
| Known deployment | https://brightlinephotography.com (Vercel Hobby constraints apply) |

## Excluded (explicit)

- `/Users/kiril/Desktop/brightline/my-neon-app`
- `/Users/kiril/Desktop/Mirotech/**`
- `/Users/kiril/Desktop/In-Transit-Remotion`

## Reuse candidates for Studio OS

- Prisma Studio* + finance + delivery models
- `/studio` + `/admin` UI surfaces
- R2 vault abstractions
- `/api/projects/*` automation contract
- tools watcher + Apps Script sheet pipeline
- n8n workflow JSON under `ops/n8n`
- AI copy generation under `lib/ai`
