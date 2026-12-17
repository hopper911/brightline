# Engineering backlog

## Epics

| Epic | Goal |
| --- | --- |
| E1 Identity & security | Single authz story; gate prod migrate |
| E2 Data consolidation | Studio* SoT; reduce dual models |
| E3 Flagship workflow | Inquiry→invoice path reliable |
| E4 DAM reliability | Watcher + R2 + attach |
| E5 Automation adapters | n8n/Airtable without dual-write drift |
| E6 AI with oversight | Copy/brief assist |
| E7 BI & QA | Metrics + SO-001 e2e |
| E8 Case study | FDE portfolio packaging |

## Backlog items

### BL-P0-001 — Gate production migrations
- **Title:** Stop auto `migrate deploy` on every main push
- **Business problem:** Schema changes can ship without deliberate approval.
- **Technical problem:** `.github/workflows/deploy.yml` runs migrate.
- **Evidence:** infrastructure-audit.md, deploy.yml
- **Recommended implementation:** Deploy build-only; use `prod-migrate.yml` with environment protection.
- **Affected repo:** brightline
- **Dependencies:** none
- **Complexity:** S
- **Acceptance:** main deploy does not migrate; manual workflow documented
- **Verification:** workflow diff + dry-run docs
- **Competency:** Production engineering
- **Commercial service:** Cloud infrastructure / production engineering

### BL-P0-002 — Identity consolidation design
- **Title:** Unify admin cookie and PlatformUser authz
- **Business problem:** Permission mistakes risk client data exposure.
- **Technical problem:** Dual identity stacks
- **Evidence:** security-audit SEC-04, schema Platform*
- **Recommended:** ADR + bridge mapping; no big-bang rewrite Day 2
- **Repo:** brightline
- **Dependencies:** none
- **Complexity:** L
- **Acceptance:** Authz matrix documented; tests cover critical paths
- **Verification:** authz.test.ts expansion
- **Competency:** Application security
- **Service:** Application modernization / security

### BL-P1-001 — Choose project SoT
- **Title:** Neon StudioProject as operational source of truth
- **Business problem:** Airtable + Neon double entry
- **Technical:** Dual tracks in docs
- **Evidence:** docs/studio-os/overview.md
- **Recommended:** Write policy; Airtable read adapter optional
- **Complexity:** M
- **Acceptance:** Owner-signed SoT decision recorded
- **Competency:** Solutions architecture
- **Service:** Business systems discovery

### BL-P1-002 — End-to-end flagship path (SO-001)
- **Title:** Implement/verify inquiry→invoice on Studio*
- **Business:** Cannot demo Studio OS value
- **Technical:** Gaps across portals
- **Evidence:** capability-matrix 0% verified functional
- **Recommended:** Vertical slice on existing models/APIs
- **Complexity:** L
- **Acceptance:** SO-001 passes on preview with synthetic data
- **Verification:** workflow-test-plan.md
- **Competency:** Full-stack + QA
- **Service:** Custom application engineering

### BL-P1-003 — Gallery model decision + delivery hardening
- **Title:** Standardize client gallery on StudioGallery or migrate legacy
- **Evidence:** schema dual Gallery*
- **Complexity:** M
- **Acceptance:** One gallery path documented and tested
- **Competency:** Data engineering
- **Service:** Data engineering

### BL-P1-004 — Expand Playwright for package delivery + SO-001 stubs
- **Evidence:** single e2e spec
- **Complexity:** M
- **Acceptance:** CI e2e covers token gallery happy path
- **Service:** Production engineering / QA

### BL-P1-005 — Watcher runbook + health signal
- **Title:** Make ingest failures visible
- **Evidence:** tools watcher operator-dependent
- **Complexity:** S
- **Acceptance:** Operator checklist + failure log location
- **Service:** Workflow automation

### BL-P2-001 — AI copy approval UX hardening
- **Evidence:** generate-copy API
- **Complexity:** M
- **Acceptance:** No publish without human confirm
- **Service:** AI implementation

### BL-P2-002 — Resolve sheetsProvider placeholder
- **Evidence:** sheetsProvider.ts throws
- **Complexity:** S
- **Acceptance:** Remove flag or implement safely (no formula clobber)
- **Service:** Systems integration

### BL-P2-003 — Align Node engine (24.x) locally/CI
- **Evidence:** engines vs Node 22 local
- **Complexity:** S
- **Service:** Cloud infrastructure

### BL-P3-001 — Retire Desktop studio-os-standalone
- **Complexity:** M
- **Acceptance:** No divergent deploy; redirect docs to `/studio`
- **Service:** Application modernization

### BL-DEF-001 — Subscription multi-tenancy billing
- **Deferred:** outside sprint

### BL-DEF-002 — Public site redesign
- **Deferred:** brand freeze

## Critical path (flagship workflow)

`BL-P0-001` → `BL-P1-001` → `BL-P0-002` (parallel design) → `BL-P1-003` → `BL-P1-002` → `BL-P1-004` → `BL-P1-005` → demo readiness.

---

## Day 2 backlog update (2026-12-16)

Architecture locked in ADRs 001–010 (Proposed). New implementation-oriented tasks:

### BL-D2-001 — Owner sign-off pack
- **Business:** Unblock Day 3 code safely
- **Technical:** Confirm Neon SoT, StudioGallery path, standalone freeze
- **Deps:** discovery-validation.md
- **Complexity:** S
- **Acceptance:** Written approval in PROJECT_STATUS or decisions/
- **Verify:** File present
- **Competency:** Business discovery
- **Rollback:** N/A

### BL-D3-001 — Additive schema foundation (gated)
- **Business:** Enable outbox/derivatives/approvals without deleting legacy
- **Technical:** Apply only approved additive models from proposed-schema.prisma.txt on non-prod first
- **Deps:** BL-P0-001, BL-D2-001, human migrate approval
- **Repo:** brightline
- **Expected files:** prisma/schema.prisma, migration SQL (when approved)
- **Acceptance:** Preview migrate succeeds; prod untouched without gate
- **Verify:** `prisma migrate` on preview only; integrity queries
- **Complexity:** M
- **Rollback:** Drop additive tables
- **Competency:** Database engineering

### BL-D3-002 — Module façade stubs
- **Business:** Clear code boundaries for CRM/Projects
- **Technical:** Add `lib/modules/{crm,projects}/` façades wrapping existing libs — no big moves
- **Deps:** ADRs 001/004
- **Acceptance:** Façades export documented services; unit tests for transition guards (minimal)
- **Complexity:** M
- **Rollback:** Delete façades; keep old imports
- **Competency:** Full-stack / architecture

### Mandatory vs optional (sprint)

| Mandatory (MVP SO-001) | Optional / defer |
| --- | --- |
| SoT policy + Studio* writes | Full legacy table deletion |
| Gallery Studio* path | Desktop UI merge |
| Invoice+Stripe test | Advanced BI |
| AI propose+approve for copy | Autonomous lead scoring |
| Outbox design | Message broker |
| Migrate gate | Multi-tenant billing |
