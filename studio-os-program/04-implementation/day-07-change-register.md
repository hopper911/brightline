# Day 7 — Change register

| Area | Change |
| --- | --- |
| Schema | Additive Day 7 collaboration migration |
| Galleries | New module + admin/client APIs + `/client/studio/[accessCode]` |
| Delivery | `StudioDeliveryPackage*` + local authenticated download |
| Finance | Module wrap; DRAFT/TEST issue; local TEST PDF |
| Projects | Prerequisite gates for CLIENT_REVIEWING / FINAL_APPROVED / DELIVERED |
| Authz | Photographer may read/write `package` |
| Admin | `/admin/projects/[id]/collaboration` + edit/assets links |
| Tests | Unit + Day 7 DB integration; `test:studio-os:db` includes Day 7 |
| Docs | Day 7 reports + DAY-08 stub |

**Not changed:** production DB/storage, Stripe live, Lenis admin scroll lock, Google Sheet formulas, public nav/brand.
