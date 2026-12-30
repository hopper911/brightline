export type LogSeverity = "debug" | "info" | "warn" | "error";

const REDACT_KEYS = new Set([
  "password",
  "token",
  "authorization",
  "secret",
  "apiKey",
  "accessToken",
  "refreshToken",
  "cookie",
  "DATABASE_URL",
  "DIRECT_URL",
  "STRIPE_SECRET_KEY",
  "ADMIN_SESSION_SECRET",
  "AUTOMATION_API_SECRET",
]);

export function sanitizeLogMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!meta) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACT_KEYS.has(k) || /secret|password|token|authorization/i.test(k)) {
      out[k] = "[REDACTED]";
      continue;
    }
    if (typeof v === "string" && /signed-url|X-Amz-Signature|access_token=/i.test(v)) {
      out[k] = "[REDACTED_URL]";
      continue;
    }
    out[k] = v;
  }
  return out;
}

export function createLogger(opts: {
  module: string;
  correlationId?: string;
}) {
  const base = {
    module: opts.module,
    correlationId: opts.correlationId,
  };

  function write(severity: LogSeverity, operation: string, meta?: Record<string, unknown>) {
    const line = {
      ts: new Date().toISOString(),
      severity,
      ...base,
      operation,
      ...sanitizeLogMeta(meta),
    };
    const payload = JSON.stringify(line);
    if (severity === "error") console.error(payload);
    else if (severity === "warn") console.warn(payload);
    else console.info(payload);
  }

  return {
    debug: (operation: string, meta?: Record<string, unknown>) => write("debug", operation, meta),
    info: (operation: string, meta?: Record<string, unknown>) => write("info", operation, meta),
    warn: (operation: string, meta?: Record<string, unknown>) => write("warn", operation, meta),
    error: (operation: string, meta?: Record<string, unknown>) => write("error", operation, meta),
  };
}
