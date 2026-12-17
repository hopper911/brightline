# DAY-07 CURSOR EXECUTION PROMPT — Client Collaboration, Delivery & Finance Foundations

**Project:** FDE-SO-001  
**Depends on:** Day 6 asset pipeline accepted (`DAY-06-IMPLEMENTATION-REPORT.md`)  
**Do not execute until Day 6 is accepted.**

---

## Objective

Connect READY `StudioMedia` to private client review → selection/approval → delivery packaging → invoice/payment status foundations—without live Stripe charges or production R2 bulk work.

Target flow:

```
READY assets → StudioGallery (PROOF/SELECTION) → client auth → selections
  → StudioApproval → delivery package → invoice draft → payment status
```

## Hard constraints

- `studio-os-dev` DB only; `db:guard` / `db:migrate:dev`.  
- No production object-storage writes unless isolated bucket approved.  
- No live payment capture; Stripe test mode only if explicitly authorized.  
- Preserve CSRF, MIME allowlist, truth locks, ADR-011 activity pattern.  
- Synthetic clients/projects only.  
- Do not begin Day 8 AI qualification.

## Inventory to reuse

| Asset | Notes |
| --- | --- |
| Day 6 READY media | `StudioMedia` + derivatives |
| `StudioGallery` / `StudioGalleryMedia` | Schema exists |
| `StudioApproval` | Schema exists; wire writes |
| Legacy `/client` gallery + selections | Reference UX; prefer StudioGallery SoT where feasible |
| `DeliveryPackage*` | Existing WorkProject-linked delivery |
| `StudioInvoice*` | Finance models present |

## Implement

1. Create PROOF gallery from READY assets for a converted project.  
2. Client-facing selection + approval persistence (`StudioApproval`).  
3. Map selections → delivery package draft (no public leak of archive keys).  
4. Invoice draft from project pricing fields (no charge).  
5. Vitest + guarded DB tests; docs + Day 8 stub.

## Acceptance

- Synthetic READY assets appear in a private gallery on devops.  
- Selection/approval recorded.  
- Invoice draft created without payment side effects.  
- Production untouched.

## Out of scope

Live Stripe, n8n, AI captions, production DAM migration, MiroTech R2 reorg.
