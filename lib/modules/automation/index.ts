export { loadAutomationConfig } from "./config";
export { publishBusinessEvent } from "./events/publish";
export {
  buildBusinessEvent,
  parseBusinessEventEnvelope,
  BUSINESS_EVENT_TYPES,
} from "./events/contracts";
export {
  processAutomationBatch,
  processBusinessEvent,
  claimPendingEvents,
  executeAutomationRun,
  retryAutomationRun,
  getAutomationStatus,
} from "./engine";
export { AUTOMATION_REGISTRY, getWorkflow, workflowsForEvent } from "./registry";
export { scanFollowUpsDue } from "./follow-up-scanner";
export {
  signWebhookPayload,
  verifyWebhookSignature,
  isAllowedWebhookUrl,
} from "./adapters/webhook-security";
export { collectAutomationMetrics } from "./metrics";
export { sendAutomationEmail, clearMockEmailDedupe } from "./adapters/email";
export { deliverSignedWebhook, clearMockWebhookDedupe } from "./adapters/webhook";
export {
  claimIntegrationDelivery,
  recordWebhookEventOnce,
} from "./adapters/durable-delivery";
export type { DeliveryDb } from "./adapters/durable-delivery";
