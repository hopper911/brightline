# Approval engine (Day 7)

**Model:** `StudioApproval`  
**Transitions:** `assertApprovalTransition` (`lib/shared/lifecycle/assert-transition.ts`)

## Flow

1. Client `submit` selections → PENDING `GALLERY_SELECTION` with `galleryRevision` + selected media IDs  
2. Admin decide → `APPROVED` | `CHANGES_REQUESTED` | `REJECTED`  
3. Stale `expectedRevision` → conflict  
4. Idempotent create/decide via unique `idempotencyKey`

## Project coupling

On `APPROVED`, gallery → `FINALIZED`. Project may move `CLIENT_REVIEWING` → `FINAL_APPROVED` only through `ProjectService.transitionStatus` when an APPROVED approval exists for the current gallery revision. Approval ≠ payment.
