# Release readiness

## Recommendation

**Released to production on December 24, 2026, after owner authorization.** Deployment `dpl_7Yg5qBeJdiHjuHCyPUKazKLDkeuY`. Previous deployment `dpl_2Tr8rVuKRRe8LzdzHjh7EKxu96Ts` remains the rollback target. Recovery branch `br-mute-wind-ahngu9fv` was kept. A Neon snapshot `pre-security-stabilization-20261224` was taken immediately before the migrations.

The branch is ready for review. It is not merged. Draft PR #8 was not merged.

## Why not go yet

Production does not have `AdminSession`. Deploying this code before that migration would close owner login, because sessions are stored in the database and issuance fails closed.

## If authorized, the order is

1. Confirm recovery branch `br-mute-wind-ahngu9fv` still exists. Do not delete it.
2. Apply `20261223200000_document_scan_disposition` and `20261223210000_server_side_sessions` to production.
3. Re-run `scripts/db/runtime-role.sql` so `brightline_runtime` can use the new tables.
4. Deploy this branch once.
5. Smoke-test public pages, owner login, logout, and one anonymous refusal. Do not upload genuine documents.

Estimated production cost: two migration statements plus one deploy. No bulk R2 moves.

## Still needs the owner

- Authorize or refuse the production migration and deployment.
- Revoke `brightline-accounting-local-verify` and remove the four portal Development R2 variables.
- Delete the unreferenced 45-byte synthetic object in the production accounting bucket, or say to leave it.
- Decide whether to rotate the 13-character production owner code.
- Leave `ADMIN_MFA_ENFORCED` unset until MFA is enrolled and recovery is confirmed.
- Branch protection on `main`, Dependabot updates, and repository visibility are unchanged.

## Pull request

Open a new draft pull request from `fix/studio-os-security-stabilization` into `release/studio-os-accounting-20261222`. Do not merge it, and do not merge PR #8, without a separate instruction.
