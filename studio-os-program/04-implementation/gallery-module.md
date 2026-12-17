# Gallery module (Day 7)

**SoT:** `StudioGallery` / `StudioGalleryMedia` + READY `StudioMedia`  
**Path:** `brightline/lib/modules/galleries/`

## Status mapping

Master-prompt labels → existing `GalleryStatus`:

| Prompt | Enum used |
| --- | --- |
| DRAFT | `DRAFT` |
| PUBLISHED | `SENT` (+ `publishedAt`, `accessCode`) |
| IN_REVIEW | `CLIENT_REVIEWING` / `SELECTIONS_RECEIVED` |
| APPROVED | `FINALIZED` |
| ARCHIVED | `ARCHIVED` |

## API

| Method | Route |
| --- | --- |
| GET/POST | `/api/admin/studio-projects/[projectId]/galleries` |
| GET/POST | `…/galleries/[galleryId]/publish` (`publish` \| `addAssets` \| `decide`) |
| POST | `/api/client/studio-gallery/session` |
| GET | `/api/client/studio-gallery` |
| POST | `/api/client/studio-gallery/selection` |
| GET | `/api/client/studio-gallery/media/[mediaId]` |

## Rules

- Only READY assets, same `projectId`
- Client session cookie scoped to `studioGalleryId` (distinct from legacy Gallery)
- Feedback sanitized (strip HTML, length limits)
- Approval idempotency via `StudioApproval.idempotencyKey`
