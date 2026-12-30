# Engineering competencies — FDE portfolio map

| Competency | Business problem | Engineering challenge | Technical approach | Existing evidence | Required improvements | Potential measurable outcome (not claimed) | MiroTech service |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Business discovery | Fragmented photographer ops | Map 16 lifecycle stages to systems | Evidence-based docs | `01-discovery/*` | Owner validation Qs | Clear SoT decision | Business systems discovery |
| Solutions architecture | Dual apps/tracks | Modular monolith vs rewrite | Propose Neon SoT + adapters | `03-architecture/*` | Day 2 ADRs | Reduced tool count | Technical consulting |
| Full-stack development | Need unified UX | Large App Router surface | Reuse `/studio` `/admin` | app routes | SO-001 slice | Faster job cycle | Custom application engineering |
| Database engineering | 87 models / duplicates | Consolidate without downtime | Studio* target model | schema.prisma | Migration plan | Fewer integrity bugs | Data engineering |
| Data pipelines | LR→web assets | Local watcher + R2 + Sheet | Sharp + Apps Script | tools/* | Health monitoring | Reliable ingest | Data pipelines / automation |
| Systems integration | Airtable/n8n/Stripe/email | Stable contracts | Bearer APIs + webhooks | ops/n8n, stripe routes | Live verify | Less manual copy | Systems integration |
| API development | Automation + portals | 304 routes | Namespace auth patterns | app/api | Reduce duplication | Stable partner APIs | API development |
| Cloud infrastructure | Vercel/Neon/R2 | Hobby limits + migrate risk | Gate migrate; direct R2 | workflows, vercel | Checklist | Safer deploys | Cloud infrastructure |
| Applied AI | Editorial copy speed | Quality + brand voice | OpenAI + human gate | lib/ai | Approval UX | Faster publishing | AI implementation |
| Workflow automation | Status-driven publish | Dual SoT drift | n8n as adapter only | docs/studio-os | SoT policy | Fewer failed publishes | Workflow automation |
| Application security | Client galleries / admin | CSRF, MIME, SSRF, dual auth | Frozen truth + proxy | lib/truth | Identity unify | Reduced incident risk | Production engineering |
| Production reliability | Monitoring/recovery | Partial observability | Sentry + runbooks | sentry, ops docs | Confirm events | Faster MTTR | Production engineering |
| QA | Prove E2E | Thin e2e | Vitest + Playwright expand | tests | SO-001 e2e | Regression safety | Production engineering |
| BI | Operate blindly | No baselines | Define metrics first | success-metrics.md | Instrument | Data-driven ops | Business intelligence |
| Customer-facing delivery | Client trust | Token delivery | package routes | delivery libs | Hardening tests | Client satisfaction | Custom engineering |

## Transferability

Studio OS patterns (CRM + project status + DAM + client approval + invoicing + AI assist) transfer to other SMB creative/service businesses (studios, agencies, field services) with domain-specific adapters — without claiming multi-tenant SaaS readiness today.
