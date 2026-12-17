import { invalidStateTransitionError } from "@/lib/shared/errors/app-error";
import {
  APPROVAL_TRANSITIONS,
  ASSET_TRANSITIONS,
  INVOICE_TRANSITIONS,
  LEAD_TRANSITIONS,
  PROJECT_TRANSITIONS,
  canTransition,
  type ApprovalLifecycleStatus,
  type AssetLifecycleStatus,
} from "@/lib/shared/lifecycle/statuses";
import type { LeadStatus, ProjectStatus, StudioInvoiceStatus } from "@prisma/client";

export function assertLeadTransition(from: LeadStatus, to: LeadStatus, correlationId?: string) {
  if (!canTransition(LEAD_TRANSITIONS, from, to)) {
    throw invalidStateTransitionError(from, to, correlationId);
  }
}

export function assertProjectTransition(
  from: ProjectStatus,
  to: ProjectStatus,
  correlationId?: string
) {
  if (!canTransition(PROJECT_TRANSITIONS, from, to)) {
    throw invalidStateTransitionError(from, to, correlationId);
  }
}

export function assertInvoiceTransition(
  from: StudioInvoiceStatus,
  to: StudioInvoiceStatus,
  correlationId?: string
) {
  if (!canTransition(INVOICE_TRANSITIONS, from, to)) {
    throw invalidStateTransitionError(from, to, correlationId);
  }
}

export function assertAssetTransition(
  from: AssetLifecycleStatus,
  to: AssetLifecycleStatus,
  correlationId?: string
) {
  if (!canTransition(ASSET_TRANSITIONS, from, to)) {
    throw invalidStateTransitionError(from, to, correlationId);
  }
}

export function assertApprovalTransition(
  from: ApprovalLifecycleStatus,
  to: ApprovalLifecycleStatus,
  correlationId?: string
) {
  if (!canTransition(APPROVAL_TRANSITIONS, from, to)) {
    throw invalidStateTransitionError(from, to, correlationId);
  }
}
