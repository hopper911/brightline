import type { PrismaClient } from "@prisma/client";
import type { DateRangeResolved } from "./contracts";

export type DeliveryAnalytics = {
  galleriesCreated: number;
  galleriesPublished: number;
  galleriesAwaitingReview: number;
  galleriesApproved: number;
  changesRequested: number;
  deliveriesPublished: number;
  downloadsRecorded: null;
  downloadsNote: string;
  avgApprovalTurnaroundMs: null;
  approvalTurnaroundNote: string;
};

export async function computeDeliveryAnalytics(
  db: Pick<PrismaClient, "studioGallery" | "studioDeliveryPackage" | "studioApproval">,
  range: DateRangeResolved
): Promise<DeliveryAnalytics> {
  const createdInRange = {
    createdAt: { gte: range.startInclusive, lt: range.endExclusive },
  };

  const [
    galleriesCreated,
    galleriesPublished,
    galleriesAwaitingReview,
    galleriesApproved,
    changesRequested,
    deliveriesPublished,
  ] = await Promise.all([
    db.studioGallery.count({ where: createdInRange }),
    db.studioGallery.count({
      where: {
        OR: [
          { publishedAt: { gte: range.startInclusive, lt: range.endExclusive } },
          { sentAt: { gte: range.startInclusive, lt: range.endExclusive } },
        ],
      },
    }),
    db.studioGallery.count({
      where: { status: { in: ["SENT", "CLIENT_REVIEWING", "SELECTIONS_RECEIVED"] } },
    }),
    db.studioGallery.count({ where: { status: "FINALIZED" } }),
    db.studioApproval.count({
      where: {
        status: "CHANGES_REQUESTED",
        createdAt: { gte: range.startInclusive, lt: range.endExclusive },
      },
    }),
    db.studioDeliveryPackage.count({
      where: {
        status: "PUBLISHED",
        publishedAt: { gte: range.startInclusive, lt: range.endExclusive },
      },
    }),
  ]);

  return {
    galleriesCreated,
    galleriesPublished,
    galleriesAwaitingReview,
    galleriesApproved,
    changesRequested,
    deliveriesPublished,
    downloadsRecorded: null,
    downloadsNote:
      "Authorized download events are not persisted as a first-class metric; N/A",
    avgApprovalTurnaroundMs: null,
    approvalTurnaroundNote:
      "No reliable approval decidedAt ↔ sentAt join persisted for all rows; turnaround N/A until backfilled",
  };
}
