/**
 * Minimal server config validation for Studio OS foundation.
 * Optional integrations must not throw when absent.
 */

import { AppError } from "@/lib/shared/errors/app-error";
import {
  loadStudioAiConfig,
  type StudioAiConfig,
} from "@/lib/modules/studio-ai/config";

export type ServerConfig = {
  nodeEnv: string;
  hasDatabaseUrl: boolean;
  hasAdminSessionSecret: boolean;
  optional: {
    openai: boolean;
    stripe: boolean;
    resend: boolean;
    automationBearer: boolean;
  };
  /** Studio OS Day 8 AI — presence/flags only; never throws when AI unset. */
  studioAi: StudioAiConfig;
};

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    nodeEnv: env.NODE_ENV ?? "development",
    hasDatabaseUrl: Boolean(env.DATABASE_URL?.trim()),
    hasAdminSessionSecret: Boolean(env.ADMIN_SESSION_SECRET?.trim()),
    optional: {
      openai: Boolean(env.OPENAI_API_KEY?.trim()),
      stripe: Boolean(env.STRIPE_SECRET_KEY?.trim()),
      resend: Boolean(env.RESEND_API_KEY?.trim()),
      automationBearer: Boolean(
        env.AUTOMATION_API_SECRET?.trim() || env.BL_INTERNAL_API_TOKEN?.trim()
      ),
    },
    studioAi: loadStudioAiConfig(env),
  };
}

/** Required only for DB-backed request handlers — not for importing modules. */
export function requireDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_URL?.trim();
  if (!url) {
    throw new AppError({
      code: "CONFIGURATION",
      publicMessage: "DATABASE_URL is not configured",
      httpStatus: 500,
    });
  }
  return url;
}
