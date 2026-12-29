# Backup and recovery

## Current recovery point

Neon branch `pre-accounting/20261223` (`br-mute-wind-ahngu9fv`) was taken from production before the December 23 accounting migration. It is still present and has no compute attached. It was not deleted.

The project is at the 10-branch limit. A new recovery branch cannot be created until the owner frees a slot or raises the limit. Do not delete the current recovery branch without explicit authorization.

Neon history retention on this plan was previously recorded as 6 hours. That is not a substitute for the recovery branch.

## What a rollback of this stabilization release would mean

The two new migrations are additive: scan columns with default `NOT_SCANNED`, and three new session tables. They do not rewrite existing business rows. On the rehearsal branch, counts of the 125 tables that already existed did not change.

Application rollback, if a later authorized deploy misbehaves: promote the previous production deployment. The current production deployment remains `dpl_2Tr8rVuKRRe8LzdzHjh7EKxu96Ts` until a new deploy is authorized. The earlier rollback deployment `dpl_8iVqn84hai4MivzeYeP4XiYLpJxG` is unchanged.

Do not restore the recovery branch over production unless the owner authorizes that irreversible step.

## Local disk

The workstation disk was nearly full during this work. About 2.8 GB was free after the verification build. That does not affect production backups.
