# Dependency security review — Day 12

**Method:** `npm audit` (no `--force`). Reachability assessed against Studio OS staging scope.

| Package | Installed (clean build) | Severity | Advisory | Prod/dev | Reachable? | Compatible fix | Regression risk | Release class |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sharp | **0.35.6** (pinned) | High (prior ≤0.35.5-rc) | GHSA-f88m-g3jw-g9cj et al. | Prod (image pipeline) | Yes for local ingest | Pin `0.35.6` + root override | Low | **Remediated** |
| zod | App: **3.24.4**; hoisted eslint may pull 4.x | High for `<4.6.6` | GHSA-mrhx-c7xc-m3w5 | Prod validation | Partial — contact message `.max(2000)` | Zod 4 is breaking | High if forced | **Accepted with mitigation** for staging; track Zod 4 migration |
| nodemailer | 9.x in app; root override `^10.6.2` | High | Multiple GHSA | Prod path exists; **live email disabled** Day 12 | Low while email mode disabled | Override toward 10.6.x on next lockfile refresh | Med (next-auth peer) | Conditional — keep email disabled |
| minimatch (via archiver/glob) | transitive | Moderate | GHSA-g3hv-75wg-m249 | ZIP delivery | Limited | Breaking archiver downgrade | Med | Accepted for staging |
| semver (babel) | transitive | Moderate | ReDoS | Dev/build | Low | `npm audit fix` | Low | Non-blocking |
| ip-address | transitive | Moderate | SSRF classification | Indirect | Low | Override `10.7.7` present at root | Low | Mitigated by override intent |
| gaxios/gcp-metadata chain | transitive | varies | — | Unlikely Studio OS path | Low | Deferred | Low | Non-blocking |

## Decisions

1. **Applied:** `sharp@0.35.6` in `brightline/package.json` + root override.  
2. **Not applied:** `npm audit fix --force`, Zod 4 upgrade.  
3. **Staging policy:** live email/AI remain disabled so nodemailer/openai attack surface stays closed.

## Remaining audit count

Expect reduced high findings after sharp pin; re-run audit on authorized lockfile refresh after commit.
