/**
 * Studio OS lifecycle maps (Day 3).
 * Uses EXISTING Prisma enum string values — does not rename DB enums.
 * Conceptual Day-3 master-prompt names are documented as aliases only.
 */

import type { LeadStatus, ProjectStatus, StudioInvoiceStatus } from "@prisma/client";

/** Conceptual → existing LeadStatus */
export const LEAD_CONCEPTUAL_ALIASES = {
  NEW: "NEW",
  CONTACTED: "REVIEWED",
  QUALIFIED: "QUALIFIED",
  CONVERTED: "WON",
  LOST: "LOST",
} as const satisfies Record<string, LeadStatus>;

/** Allowed LeadStatus transitions (existing enum). */
export const LEAD_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  NEW: ["REVIEWED", "QUALIFIED", "FOLLOW_UP_NEEDED", "LOST", "ARCHIVED"],
  REVIEWED: ["QUALIFIED", "FOLLOW_UP_NEEDED", "PROPOSAL_PENDING", "LOST", "ARCHIVED"],
  QUALIFIED: ["PROPOSAL_PENDING", "WON", "FOLLOW_UP_NEEDED", "LOST", "ARCHIVED"],
  FOLLOW_UP_NEEDED: ["REVIEWED", "QUALIFIED", "PROPOSAL_PENDING", "LOST", "ARCHIVED"],
  PROPOSAL_PENDING: ["WON", "FOLLOW_UP_NEEDED", "LOST", "ARCHIVED"],
  WON: ["ARCHIVED"],
  LOST: ["REVIEWED", "ARCHIVED"],
  ARCHIVED: [],
};

/**
 * Conceptual project states → nearest existing ProjectStatus.
 * DRAFT≈INQUIRY, CONFIRMED≈PLANNED, IN_PRODUCTION≈EDITING, etc.
 */
export const PROJECT_CONCEPTUAL_ALIASES = {
  DRAFT: "INQUIRY",
  CONFIRMED: "PLANNED",
  SCHEDULED: "SCHEDULED",
  IN_PRODUCTION: "EDITING",
  IN_REVIEW: "CLIENT_REVIEWING",
  APPROVED: "FINAL_APPROVED",
  DELIVERED: "DELIVERED",
  COMPLETED: "PUBLISHED",
  CANCELLED: "ARCHIVED",
} as const satisfies Record<string, ProjectStatus>;

export const PROJECT_TRANSITIONS: Record<ProjectStatus, readonly ProjectStatus[]> = {
  INQUIRY: ["PLANNED", "SCHEDULED", "ARCHIVED"],
  PLANNED: ["SCHEDULED", "INQUIRY", "ARCHIVED"],
  SCHEDULED: ["SHOT", "PLANNED", "ARCHIVED"],
  SHOT: ["INGESTING", "EDITING", "ARCHIVED"],
  INGESTING: ["EDITING", "PROOF_READY", "ARCHIVED"],
  EDITING: ["PROOF_READY", "CLIENT_REVIEWING", "ARCHIVED"],
  PROOF_READY: ["CLIENT_REVIEWING", "EDITING", "ARCHIVED"],
  CLIENT_REVIEWING: ["FINAL_APPROVED", "EDITING", "PROOF_READY", "ARCHIVED"],
  FINAL_APPROVED: ["DELIVERED", "CASE_STUDY_DRAFT", "ARCHIVED"],
  DELIVERED: ["CASE_STUDY_DRAFT", "PUBLISHED", "ARCHIVED"],
  CASE_STUDY_DRAFT: ["PUBLISHED", "DELIVERED", "ARCHIVED"],
  PUBLISHED: ["ARCHIVED"],
  ARCHIVED: [],
};

export const INVOICE_TRANSITIONS: Record<
  StudioInvoiceStatus,
  readonly StudioInvoiceStatus[]
> = {
  DRAFT: ["SENT", "VOID", "CANCELED"],
  SENT: ["VIEWED", "PARTIALLY_PAID", "PAID", "OVERDUE", "FAILED", "VOID", "CANCELED"],
  VIEWED: ["PARTIALLY_PAID", "PAID", "OVERDUE", "FAILED", "VOID", "CANCELED"],
  PARTIALLY_PAID: ["PAID", "OVERDUE", "FAILED", "VOID"],
  PAID: [],
  FAILED: ["SENT", "VOID", "CANCELED"],
  OVERDUE: ["PARTIALLY_PAID", "PAID", "FAILED", "VOID", "CANCELED"],
  CANCELED: [],
  VOID: [],
};

export type AssetLifecycleStatus =
  | "PENDING"
  | "UPLOADING"
  | "UPLOADED"
  | "PROCESSING"
  | "READY"
  | "FAILED";

export const ASSET_TRANSITIONS: Record<
  AssetLifecycleStatus,
  readonly AssetLifecycleStatus[]
> = {
  PENDING: ["UPLOADING", "UPLOADED", "FAILED"],
  UPLOADING: ["UPLOADED", "FAILED"],
  UPLOADED: ["PROCESSING", "READY", "FAILED"],
  PROCESSING: ["READY", "FAILED"],
  READY: ["FAILED"],
  FAILED: ["PENDING", "UPLOADING", "UPLOADED"],
};

export type ApprovalLifecycleStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CHANGES_REQUESTED";

export const APPROVAL_TRANSITIONS: Record<
  ApprovalLifecycleStatus,
  readonly ApprovalLifecycleStatus[]
> = {
  PENDING: ["APPROVED", "REJECTED", "CHANGES_REQUESTED"],
  CHANGES_REQUESTED: ["PENDING", "APPROVED", "REJECTED"],
  APPROVED: [],
  REJECTED: ["PENDING"],
};

export function canTransition<T extends string>(
  table: Record<T, readonly T[]>,
  from: T,
  to: T
): boolean {
  if (from === to) return true;
  const allowed = table[from];
  return Array.isArray(allowed) && allowed.includes(to);
}
