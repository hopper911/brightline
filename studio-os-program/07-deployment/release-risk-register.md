# Release risk register — Day 11

| ID | Description | Module | Sev | Likelihood | Business impact | Evidence | Remediation | Status | Verification | Release class |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-D11-01 | Cloud object storage not isolated (R2 may point at prod Spaces) | Assets/Delivery | P1 | Med | Data residency / accidental prod writes | Env review; no `studio-os-dev-assets` | Provision dedicated bucket + scoped creds; keep local default | Open | Provisioning + signed URL tests | Blocker for cloud delivery only |
| R-D11-02 | Browser E2E SO-001 blocked (no committed auth fixture) | QA | P1 | High | Unverified UX journey | Playwright needs admin login | Synthetic admin + storage-state (gitignored) on Day 12 | Open | SO-001 browser | Blocker for “full journey verified” claim |
| R-D11-03 | Live OpenAI / n8n / email unverified | AI / Automation | P2 | High | Optional integrations unavailable | Config disabled-by-default | Authorized live eval Day 12+ | Deferred | Live eval procedure | Not blocker if mock/local scope |
| R-D11-04 | Stripe deferred | Finance | P3 | High | No live payments | ADR / Day 7 scope | Separate sprint | Deferred | N/A | Not blocker for TEST invoices |
| R-D11-05 | Financial scan limit 5k | Analytics | P2 | Med | Partial totals if >5k invoices | `finance-metrics` completeness | Completeness flag shipped; prefer DB aggregates long-term | Mitigated | Unit test truncation | Conditional — UI must show incompleteness |
| R-D11-06 | Prisma CLI FS deadlock locally | DX / Migrations | P2 | Med | Slow regenerate | errno -11 history | Isolated Prisma 5.22 `/tmp` generate; lockfile `^5.22.0` | Mitigated | Client regenerate procedure | Not release blocker |
| R-D11-07 | In-memory webhook/adapter dedupe alone | Automation | P1 | Med | Duplicate side effects across workers | Day 9 adapters | Durable `StudioWebhookReplay` + `StudioIntegrationDelivery` | Mitigated | Day 11 DB tests | Was blocker; remediated for DB-backed path |
| R-D11-08 | Notification title fingerprint fallback | Automation | P2 | Low | Dup notifications if durable claim unavailable | Registry fallback | Prefer delivery claim; title is secondary | Mitigated | Registry code review | P2 |
| R-D11-09 | Pending automation events (historical) | Automation | P2 | Low | Stale queue | Day 11 query: 108 PROCESSED / 0 PENDING | Lease recovery already in engine; monitor admin health | Observed clear | Admin health queue | Monitor |
| R-D11-10 | Uncommitted Days 3–11 tree | VCS | P1 | High | Loss of work / review risk | Dirty tree on `151e62b` | Authorized commit plan | Open | Commit authorization | Process blocker |
| R-D11-11 | Production deploy of Studio OS without staging | Deploy | P0 | Med | Customer impact | No staging verified | Staging/preview first; prod migrate gated | Open | Day 12 | Production deploy blocker |
| R-D11-12 | Dependency vulns (sharp, zod major) | Supply chain | P2 | Med | Image/parser risk | `npm audit` 17 issues | Targeted upgrades after eval; no `--force` | Open | Audit re-run | Conditional |
| R-D11-13 | Rate limits process-local | Public inquiry | P2 | Med | Weak under multi-instance | Existing rate-limit patterns | Document; durable when infra available | Documented | Architecture note | Conditional at scale |
| R-D11-14 | Schema reconstruction from migrations not re-run on empty DB | Migrations | P2 | Low | Reproducibility gap | Dev DB reused; not reset | Empty test DB rebuild Day 12 if authorized | Open | Fresh migrate | Conditional |

## Severity key

- **P0** immediate critical  
- **P1** high-priority release requirement  
- **P2** important / conditional  
- **P3** deferred optimization
