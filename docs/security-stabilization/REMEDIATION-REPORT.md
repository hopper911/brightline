# Remediation report

Branch `fix/studio-os-security-stabilization`. Commits on top of `ea96e3f`:

| Commit | Change |
| --- | --- |
| `cc4f3a9` | Per-file scan disposition, import hardening, accountant scope and export permissions |
| `df718e0` | Server-side owner and accountant sessions, owner MFA not enforced, login hardening |
| `07adcf5` | Narrow dependency upgrades |
| `8aa20cf` | Builds fail on type errors; local-database suites skip when that database is absent |

## What changed

Document and import access now requires a clean scan of the current bytes. Owner and accountant sessions are rows in the database. Logout, idle timeout (2 hours), absolute lifetime (8 hours), access revocation, and authenticator changes end those rows. A signed cookie alone is not enough.

Owner login has no default code. Deployed environments refuse a short code and require a dedicated session secret of at least 32 characters. Login errors do not name configuration. Cookies are `HttpOnly`, `Secure` on Vercel, and `SameSite=Lax`.

Owner MFA can be enrolled at `/admin/settings/security`. It is not required at login unless `ADMIN_MFA_ENFORCED=1`. That flag is not set in production. Do not set it until enrollment, recovery codes, a lockout plan, and explicit authorization exist.

## What did not change

Public navigation, brand marks, the admin sidebar scroll lock, Google Sheet formulas, `lib/truth`, accountant invitations, accountant uploads, and production data.

## Migrations required before this branch can serve production

1. `20261223200000_document_scan_disposition`
2. `20261223210000_server_side_sessions`

Both were applied on the rehearsal branch `rehearse/studio-os-migrate`. Row counts of the 125 existing public tables were unchanged. Production still has 76 finished migrations and does not have `AdminSession`. Until the second migration is applied, this code cannot issue owner sessions.
