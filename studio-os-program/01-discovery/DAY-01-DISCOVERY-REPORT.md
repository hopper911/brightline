# DAY-01 DISCOVERY REPORT — Studio OS (FDE-SO-001)

**Date:** 2026-12-16  
**Client:** Bright Line Photography  
**Provider:** MiroTech Solutions — Forward Deployed Engineering  
**Classification:** Evidence-based discovery; assumptions marked; no fabricated KPIs

---

## 1. Executive summary

Bright Line already operates a substantial production platform: a Next.js App Router monolith on Vercel with Neon (87 Prisma models), Cloudflare R2 media, Stripe, email, OpenAI assists, admin/studio/accountant/client portals, and a documented Lightroom→R2 ingest path. Studio OS is partially realized as in-app `/studio` plus Airtable/n8n automation artifacts—not a greenfield product.

The primary consolidation challenge is **fragmentation of truth** (Airtable vs Neon; legacy Client/Project/Gallery vs Studio*; admin cookie vs Platform identity) and a **non-canonical Desktop Studio OS UI** (Next 15) parallel to production. Day 1 verified architecture and inventory extensively; **0% of capabilities meet the “verified functional” bar** under the execution-evidence rule. Sufficient information exists to proceed to Day 2 unified architecture planning after owner decisions on SoT and gallery path.

## 2. Business context

BRIGHTLINE Photography serves NJ/NY metro commercial work across architecture/real estate, campaign/advertising, and corporate/executive pillars. Studio OS is the intended unified operating system; Bright Line is the flagship implementation case study for MiroTech FDE.

## 3. Project objectives

- Understand current business + technical systems.
- Identify reuse vs redevelopment for Studio OS.
- Produce architecture, backlog, and a 14-day roadmap protecting the end-to-end workflow.
- Generate portfolio-grade evidence without claiming unverified outcomes.

## 4. Scope and exclusions

**In:** brightline monorepo (`brightline` + `tools` + `docs` + `ops`); light inventory of Desktop Studio OS trees.  
**Out:** MiroTech product apps, `my-neon-app`, In-Transit-Remotion, source code changes, installs, migrations, deploys, commits, secret exposure.

## 5. Current business workflow

Sixteen lifecycle stages documented in `01-discovery/current-workflow.md`. Parallel tracks: media ingest (Lightroom/watcher/Sheet/R2) and Studio publishing (Airtable/n8n/Neon). Join point is R2 attachment to projects.

## 6. Repository inventory

See `02-technical-audit/repository-inventory.md`. Canonical git: `/Users/kiril/Desktop/brightline/brightline` on `architecture/platform-foundation` @ `151e62b`.

## 7. Technology inventory

See `02-technical-audit/technology-inventory.md`. Core verified stack: Next 16.3.3, React 19.2.3, Prisma 5.22, Neon, R2, Stripe 22.6, Resend, OpenAI, Sentry, Vitest, Playwright. Local Node v22.22.0 vs engines `24.x` mismatch noted.

## 8. Application architecture

Modular monolith with 304 API routes; portals at `/admin`, `/studio`, `/accountant`, `/client`. Sidecars: tools watcher, Sheet, n8n. Details: `02-technical-audit/application-audit.md`, `03-architecture/current-architecture.md`.

## 9. Database architecture

87 models; severe duplication across legacy vs Studio vs Platform layers. Recommended SoT: Neon Studio* for ops/CMS; R2 for bytes; Sheet as ingest ledger only. See `02-technical-audit/database-audit.md`.

## 10. Integration architecture

R2, Neon, Sheet, Airtable/n8n, Stripe, email, OpenAI, Turnstile, Canva, crons. Studio Sheets provider is a **placeholder that throws**. See `02-technical-audit/api-audit.md`, `05-integrations/integration-inventory.md`.

## 11. Infrastructure findings

Vercel project `brightline`; production `brightlinephotography.com`; GitHub Actions CI; **deploy.yml migrates on main** (P0 risk). Live Neon/Vercel/R2 dashboards not queried Day 1 (blocked). Hobby transfer constraints apply.

## 12. Capability matrix summary

40 capabilities scored: **0% verified functional**, ~45% implemented-unverified, ~40% partial. See `02-technical-audit/capability-matrix.md`.

## 13. Baseline quality assurance results

See `06-testing/baseline-test-results.md` (commands, Pass/Fail/Blocked). SO-001 E2E is planned; live Stripe/Airtable/n8n not executed.

## 14. Security findings

Frozen CSRF/MIME/SSRF baseline is a strength. Medium/High: dual auth, high-privilege automation Bearer, migrate-on-main, Sheet formula clobber risk. See `02-technical-audit/security-audit.md`.

## 15. Technical debt

Dual SoT/models/auth, stub next-auth, placeholder sheets sync, Desktop forks, thin e2e, Hobby transfer patterns. See `02-technical-audit/technical-debt.md`.

## 16. Critical engineering gaps

1. No single operational source of truth for projects.  
2. Flagship inquiry→invoice path not execution-verified.  
3. Gallery dualism.  
4. Identity dualism.  
5. Production migrate automation risk.  
6. Ingest dependent on unmonitored local watcher.

## 17. Consolidation recommendations

- Keep modular monolith; reuse `/studio` + Studio* + tools pipeline.  
- Neon SoT; Airtable/n8n as adapters.  
- Retire or freeze Desktop `studio-os-standalone`.  
- Gate production migrations.  
- Defer SaaS multi-tenant billing and public redesigns.

## 18. Prioritized implementation roadmap

Days 2–14 adjusted in `04-implementation/sprint-roadmap.md`. Critical path items in `04-implementation/engineering-backlog.md` (BL-P0-001 → SoT → gallery → SO-001 → e2e).

## 19. Forward deployed engineering opportunities

Mapped in `08-case-study/engineering-competencies.md` to MiroTech services (discovery, architecture, full-stack, data, integration, AI, automation, cloud, security, BI).

## 20. Outstanding questions

1. Is Airtable still ops SoT or can Neon own it?  
2. Which gallery system is live for clients?  
3. Is the Lightroom watcher continuously running?  
4. Stripe live vs test usage for studio invoices?  
5. Timeline to retire standalone Studio OS UI?  
6. Confirm production deploy SHA vs git HEAD.

## 21. Day 2 recommended activities

1. Owner workshop on SoT + gallery + standalone retire decisions.  
2. Write ADRs for modular monolith boundaries and auth bridge.  
3. Draft data consolidation map (no prod migrate).  
4. Implement BL-P0-001 migrate gate plan (docs/PR).  
5. Define SO-001 acceptance checklist on preview environment.

---

**Documentation root:** `/Users/kiril/Desktop/brightline/studio-os-program`  
**Day 1 status:** Discovery documentation complete pending quality gate and baseline test result finalization.
