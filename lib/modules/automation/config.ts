export type AutomationIntegrationMode = "disabled" | "mock" | "live";

export type StudioAutomationConfig = {
  enabled: boolean;
  emailMode: AutomationIntegrationMode;
  webhookMode: AutomationIntegrationMode;
  n8nMode: AutomationIntegrationMode;
  webhookUrl: string | null;
  webhookSecret: string | null;
  n8nWebhookUrl: string | null;
  allowedWebhookHosts: string[];
  maxBatch: number;
  leaseSeconds: number;
};

function mode(raw: string | undefined, fallback: AutomationIntegrationMode): AutomationIntegrationMode {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "mock" || v === "live" || v === "disabled") return v;
  return fallback;
}

export function loadAutomationConfig(env: NodeJS.ProcessEnv = process.env): StudioAutomationConfig {
  const enabled =
    env.STUDIO_OS_AUTOMATION_ENABLED === "1" ||
    env.STUDIO_OS_AUTOMATION_ENABLED?.toLowerCase() === "true";
  const hosts = (env.STUDIO_OS_AUTOMATION_ALLOWED_WEBHOOK_HOSTS ?? "127.0.0.1,localhost")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  return {
    enabled,
    emailMode: enabled ? mode(env.STUDIO_OS_AUTOMATION_EMAIL_MODE, "mock") : "disabled",
    webhookMode: enabled ? mode(env.STUDIO_OS_AUTOMATION_WEBHOOK_MODE, "mock") : "disabled",
    n8nMode: enabled ? mode(env.STUDIO_OS_AUTOMATION_N8N_MODE, "mock") : "disabled",
    webhookUrl: env.STUDIO_OS_AUTOMATION_WEBHOOK_URL?.trim() || null,
    webhookSecret: env.STUDIO_OS_AUTOMATION_WEBHOOK_SECRET?.trim() || null,
    n8nWebhookUrl: env.STUDIO_OS_AUTOMATION_N8N_WEBHOOK_URL?.trim() || null,
    allowedWebhookHosts: hosts,
    maxBatch: Math.min(100, Math.max(1, Number(env.STUDIO_OS_AUTOMATION_MAX_BATCH) || 20)),
    leaseSeconds: Math.min(300, Math.max(5, Number(env.STUDIO_OS_AUTOMATION_LEASE_SECONDS) || 30)),
  };
}
