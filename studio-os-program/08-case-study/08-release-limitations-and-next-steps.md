# Release limitations and next steps

| Limitation | Status | Impact | Action | Auth needed | Verify | Blocks |
| --- | --- | --- | --- | --- | --- | --- |
| Uncommitted source | Open | Review/risk of loss | Reviewed commit plan | Commit auth | git log | Hosted + process |
| `npm ci` failure | Open | Repro installs | Refresh lockfile / peers | Review | `npm ci` | Clean CI |
| Full-repo TypeScript debt | Open (20 pre-existing) | Strict CI | Separate cleanup | Optional | `tsc` | Strict gates |
| Node 22 vs engines 24.x | Open | Engine warnings | Align local/CI Node | Optional | engines check | Soft |
| Dependency advisories | Partial (sharp fixed) | Supply chain | Zod/nodemailer plan | Review | npm audit | Soft if email off |
| Empty DB migrate rebuild | Not run | Repro schema | Empty Neon branch migrate | DB auth | migrate deploy | Prod migrate confidence |
| Browser SO-001 | Incomplete | UX proof | Run Playwright journey | — | traces | Hosted “verified UX” |
| Isolated cloud storage | Not provisioned | Hosted assets | `studio-os-dev-assets` | Infra auth | signed URL tests | Hosted delivery |
| Hosted staging | Not deployed | Remote demo | Protected preview | Deploy auth | smoke | Hosted demo |
| Live OpenAI | Deferred | Live AI story | Bounded eval | Spend auth | eval log | Live AI claim |
| Live n8n / email | Deferred | External automation | Sandbox | Integration auth | signed delivery | Live integration claim |
| Stripe | Deferred | Payments | Separate scope | Product auth | test mode | Payments |

## Roadmap (no Day 13 coding)

1. Authorize commits → push feature branch  
2. Lockfile + CI green  
3. Protected preview with studio-os-dev  
4. Bucket + delivery verify **or** keep hosted delivery disabled  
5. Complete browser SO-001 + screenshots  
6. Optional live integrations under ceilings  
7. Only then consider production authorization  

**Production remains NO-GO.**
