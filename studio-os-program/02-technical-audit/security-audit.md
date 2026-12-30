# Security and production readiness (static)

**Method:** read-only code/config review. No exploitation, penetration, or production mutation.

## Findings

| ID | Severity | Description | Evidence | Business impact | Remediation | Verification |
| --- | --- | --- | --- | --- | --- | --- |
| SEC-01 | Informational | CSRF protection prefixes frozen for admin/studio/accountant/AI | `lib/truth/security.ts`, `proxy.ts` | Reduces CSRF on operator APIs | Maintain; do not weaken | `truth.test.ts` |
| SEC-02 | Informational | Upload MIME allowlist blocks SVG/HTML | `ALLOWED_UPLOAD_MIME_TYPES` / upload-mime | Reduces stored XSS via uploads | Keep allowlist | unit tests |
| SEC-03 | Informational | SSRF-safe fetch helpers mandated | `SECURITY_MUST_USE` | Prevents SSRF via user URLs | Enforce in review | grep for bare fetch |
| SEC-04 | Medium | Dual auth systems (admin HMAC cookie vs PlatformUser RBAC) | `admin-session.ts`, `lib/platform/**` | Confused deputy / inconsistent isolation | Consolidate identity Day 11 focus | authz tests + manual matrix |
| SEC-05 | Medium | Automation Bearer tokens are high privilege for `/api/projects` | `lib/api/automation-auth.ts` | Compromise of n8n secret → CMS write | Rotate; scope tokens; audit logs | secret rotation checklist |
| SEC-06 | Medium | Client gallery access relies on token/session correctness | `client-gallery-session.ts`, GalleryAccessToken | Gallery data leak if token weak/leaked | Ensure entropy, expiry, rate limits | package delivery e2e |
| SEC-07 | Low | next-auth stub may confuse future auth work | `lib/auth.ts` | False sense of OAuth readiness | Document or remove | code review |
| SEC-08 | High | `deploy.yml` runs `prisma migrate deploy` on main | `.github/workflows/deploy.yml` | Accidental schema change to prod | Gate migrate; prefer prod-migrate workflow | workflow review |
| SEC-09 | Medium | Sheet Apps Script write path can clobber formulas if changed carelessly | rules + `tools/doPost.gs` | Corrupt ingest ledger | Formula-safe writes only | diagnose-sheet scripts |
| SEC-10 | Low | Local Node 22 vs engines 24.x | package.json engines | Divergent crypto/runtime behavior | Align Node locally/CI | version check |
| SEC-11 | Medium | Live secret hygiene / rotation cadence | Not verified Day 1 | Credential sprawl | Owner rotation schedule | [Blocked] vault audit |
| SEC-12 | Low | Standalone Studio OS on Desktop may hold separate env secrets | Desktop trees | Shadow credentials | Inventory & revoke unused | manual |

## Positive controls observed

- CSRF login exemptions limited to admin/accountant login paths.
- Package/final-package rate limiting and expiry patterns documented in frozen truth.
- AccountantPermission granular model exists.
- Sentry instrumentation present.

## Not performed

Intrusive scanning, credential stuffing, production webhook replay, live RBAC penetration.
