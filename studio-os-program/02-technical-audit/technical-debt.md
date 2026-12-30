# Technical debt register

| ID | Debt | Impact | Evidence | Suggested disposition |
| --- | --- | --- | --- | --- |
| TD-01 | Dual CRM: Airtable + Neon Studio | Status drift, double entry | docs/studio-os/overview.md | Choose Neon SoT; Airtable adapter |
| TD-02 | Dual client/project/gallery models | Query confusion, auth gaps | schema.prisma | Migrate to Studio* |
| TD-03 | Dual admin identity (cookie vs Platform) | Authz bugs | lib/admin-session vs platform | Unify |
| TD-04 | next-auth stub dependency | Noise | lib/auth.ts | Remove or implement |
| TD-05 | sheetsProvider placeholder | Dead feature flag | sheetsProvider.ts | Implement or delete flag |
| TD-06 | Desktop Studio OS forks (Next 15) | Divergent UX/API | studio-os-standalone | Retire or merge |
| TD-07 | Next version override vs lockfile | Reproducibility | root package vs lock 16.3.3 | Single pin |
| TD-08 | Thin Playwright coverage | Regressions in delivery path | e2e/ one spec | Expand SO-001 e2e |
| TD-09 | Auto migrate on main deploy | Prod risk | deploy.yml | Manual migrate gate |
| TD-10 | Media ops through Vercel | Hobby transfer burn | vercel-hobby rule | Prefer direct R2 local |
| TD-11 | Parallel WorkProject vs StudioProject publishing | CMS confusion | product workflow docs | Single publish pipeline |
| TD-12 | Incomplete KPI instrumentation | Blind ops | success-metrics.md | AnalyticsSnapshot wiring |
