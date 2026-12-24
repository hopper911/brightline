# Infrastructure security

Read-only review, December 23, 2026. No credential values are recorded here.

## GitHub `hopper911/brightline`

| Check | Result |
| --- | --- |
| Visibility | Public |
| Secret scanning | Enabled, including push protection |
| Open secret-scanning alerts | 0 |
| Dependabot security updates | Disabled |
| `main` protection | None |
| Rulesets | 0 |
| Default Actions token | Read |
| History scan of 11 remote branches, 265 commits | No live secrets. Two placeholder values in old example files |

The repository was not made private, history was not rewritten, and branches were not deleted.

## Vercel

| Check | Result |
| --- | --- |
| Production project | `brightline`, domain `brightlinephotography.com` |
| Preview project | `brightline-portal` |
| Preview protection | Anonymous request received 302 to Vercel login |
| Preview database | Rehearsal branch. Login rate-limit rows and session rows appeared there |
| Production `ADMIN_SESSION_SECRET` | Present. Length was not re-read |
| Production `ADMIN_MFA_ENFORCED` | Not set |
| `TRUST_PROXY_HEADERS` | Not set in production, which is correct on Vercel |

This branch's preview login variables are scoped to `release/studio-os-accounting-20261222`, because Vercel refused a scope for a branch that is not yet on GitHub. The verified preview was deployed so that Vercel associated it with that branch. The code is `8aa20cf`.

## Neon

| Check | Result |
| --- | --- |
| Production branch | `br-broad-night-ahm7260a` |
| Recovery branch | `br-mute-wind-ahngu9fv` (`pre-accounting/20261223`) still present |
| Branch count | 10 of 10 |
| Production finished migrations | 76 |
| Production public tables | 126 |
| `AdminSession` in production | Absent, as expected before authorization |
| Live production sessions during the check | `brightline_app` only |
| `brightline_app` | Login, not superuser, no bypass RLS, no create role or database |
| `neondb_owner` | Bypass RLS. Used for migrations, not observed in application sessions |

## Cloudflare R2

| Check | Result |
| --- | --- |
| Temporary token `brightline-accounting-local-verify` | Still accepted a list of `brightline-accounting-private-dev` |
| Portal Development variables | `ACCOUNTING_R2_BUCKET`, `ACCOUNTING_R2_ACCESS_KEY_ID`, `ACCOUNTING_R2_SECRET_ACCESS_KEY`, `ACCOUNTING_R2_ENDPOINT` still present |
| Preview and production credentials | Not modified |
| Production orphan | 45-byte synthetic object still recorded; not deleted |

## Malware scanning

Recommendation only, not activated: keep ClamAV on a host the application can reach, or a scanning service the owner approves. Until then, restricted mode stays in force. No external service was activated.
