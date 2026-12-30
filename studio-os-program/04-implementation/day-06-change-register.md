# Day 6 change register

| Change | Type | Target |
| --- | --- | --- |
| StudioMedia processing columns + unique checksum | Migration | studio-os-dev only |
| legacyLeadId IF NOT EXISTS reconcile | Migration | studio-os-dev only |
| `lib/modules/assets` | Feature | app |
| Ingest CLI + npm scripts | Tooling | local |
| Admin assets API/UI | Feature | admin |
| Local storage default | Safety | no prod Spaces writes |
| Docs under `04-implementation/`, `05-integrations/`, `06-testing/`, `07-deployment/`, `08-case-study/` | Docs | studio-os-program |

**Not changed:** production Neon, production Spaces objects, Vercel env, git remote.
