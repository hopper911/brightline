# Security assessment — Studio OS Day 11

**Scope:** Owned Bright Line / Studio OS Next.js application (development).  
**Not claimed:** Formal penetration test, SOC2, PCI, or compliance certification.

## Method

OWASP-style categories applied to server routes and services handling leads, clients, assets, galleries, delivery, invoices, AI, automation, and analytics.

## Findings

| ID | Area | Finding | Severity | Remediation / status |
| --- | --- | --- | --- | --- |
| S-01 | AuthN | Admin uses existing session/cookie path; client gallery uses signed session cookies (not bare cuid) | — | Preserve; no prod bypass routes added |
| S-02 | AuthZ | Client sessions scoped to gallery/package; expanded role matrix Day 11 | Med→Low | Unit matrix tests; route loaders reject other galleries |
| S-03 | CSRF | Existing edge CSRF on admin/studio/accountant APIs (truth lock) | — | Do not weaken |
| S-04 | Upload | MIME allowlist, magic bytes, path/realpath, symlink escape checks (Day 6) | — | Verified by unit/DB tests |
| S-05 | SSRF | Webhook host allowlist + metadata IP block | Low | Unit tests |
| S-06 | Webhook replay | Was in-memory; now durable unique `(scope,eventId)` | High→Mitigated | Signature verify **before** record |
| S-07 | Secrets | Env-only; redacting logger; gitignore `.env*` | — | Scan: no secrets in untracked set |
| S-08 | Error disclosure | Public health minimal; admin health auth-gated | — | Shipped |
| S-09 | Rate limit | Process-local limitations multi-instance | Med | Documented; durable later |
| S-10 | AI | Disabled by default; mock/live split; no auto-mutation of CRM | — | Live blocked without auth |
| S-11 | Finance | TEST invoices excluded from business dashboard aggregates | Med→Mitigated | Day 11 dashboard filter |
| S-12 | Storage | Local root restricted; cloud prod creds must not be used for writes | High (if misconfigured) | Local default; cloud blocked pending bucket |

## Explicit non-claims

No external scanning of third-party systems. No production probing.
