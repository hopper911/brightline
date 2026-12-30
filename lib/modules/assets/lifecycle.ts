import type { StudioMediaProcessingStatus } from "@prisma/client";
import {
  ASSET_TRANSITIONS,
  type AssetLifecycleStatus,
} from "@/lib/shared/lifecycle/statuses";
import { assertAssetTransition } from "@/lib/shared/lifecycle/assert-transition";

export function asAssetLifecycle(
  status: StudioMediaProcessingStatus
): AssetLifecycleStatus {
  return status as AssetLifecycleStatus;
}

export function assertMediaStatusTransition(
  from: StudioMediaProcessingStatus,
  to: StudioMediaProcessingStatus,
  correlationId?: string
) {
  assertAssetTransition(
    asAssetLifecycle(from),
    asAssetLifecycle(to),
    correlationId
  );
}

export function canRetryFailed(status: StudioMediaProcessingStatus) {
  return status === "FAILED";
}

export function allowedNextStatuses(from: StudioMediaProcessingStatus) {
  return ASSET_TRANSITIONS[asAssetLifecycle(from)];
}
