# Digital asset management (Day 6)

## SoT

`StudioMedia` (+ `StudioMediaDerivative`) linked to `StudioProject`.

## Visibility

| Class | Prefix / rule |
| --- | --- |
| Studio OS private project assets | `studio-os/dev/projects/{projectId}/assets/…` |
| Public portfolio | existing `portfolio/`, `work/`, … (unchanged) |
| Client review (legacy) | `client-galleries/` |
| Delivery | `delivery/` |

Day 6 does not publish StudioMedia to public CDN.

## Idempotency

`@@unique([projectId, contentSha256])` — same bytes in same project → duplicate hit, no new row.

## Module

`brightline/lib/modules/assets/`
