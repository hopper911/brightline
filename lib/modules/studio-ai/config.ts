/**
 * Studio OS AI configuration — safe defaults; never throws on import.
 */

export type StudioAiProviderKind = "mock" | "openai" | "disabled";

export type StudioAiConfig = {
  enabled: boolean;
  provider: StudioAiProviderKind;
  model: string;
  maxOutputTokens: number;
  timeoutMs: number;
  maxRequestsPerDay: number;
  allowLiveDev: boolean;
  hasOpenAiKey: boolean;
  /** When set, estimated cost may be computed; otherwise cost stays unavailable. */
  inputTokenPriceUsd: number | null;
  outputTokenPriceUsd: number | null;
  maxInputChars: number;
};

function parseIntEnv(raw: string | undefined, fallback: number, min: number, max: number) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function parseProvider(raw: string | undefined): StudioAiProviderKind {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "openai" || v === "mock" || v === "disabled") return v;
  return "mock";
}

function parsePrice(raw: string | undefined): number | null {
  if (!raw?.trim()) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function loadStudioAiConfig(env: NodeJS.ProcessEnv = process.env): StudioAiConfig {
  const enabled =
    env.STUDIO_OS_AI_ENABLED === "1" ||
    env.STUDIO_OS_AI_ENABLED?.toLowerCase() === "true";
  const allowLiveDev =
    env.STUDIO_OS_AI_ALLOW_LIVE_DEV === "1" ||
    env.STUDIO_OS_AI_ALLOW_LIVE_DEV?.toLowerCase() === "true";
  const hasOpenAiKey = Boolean(env.OPENAI_API_KEY?.trim());
  let provider = parseProvider(env.STUDIO_OS_AI_PROVIDER);

  // Fail safe: openai without key or live gate → mock (or disabled if feature off)
  if (!enabled) {
    provider = "disabled";
  } else if (provider === "openai" && (!hasOpenAiKey || !allowLiveDev)) {
    provider = "mock";
  }

  return {
    enabled,
    provider,
    model:
      env.STUDIO_OS_AI_MODEL?.trim() ||
      env.OPENAI_MODEL?.trim() ||
      "gpt-4o-mini",
    maxOutputTokens: parseIntEnv(env.STUDIO_OS_AI_MAX_OUTPUT_TOKENS, 2048, 256, 8192),
    timeoutMs: parseIntEnv(env.STUDIO_OS_AI_TIMEOUT_MS, 30_000, 3_000, 120_000),
    maxRequestsPerDay: parseIntEnv(env.STUDIO_OS_AI_MAX_REQUESTS_PER_DAY, 50, 1, 10_000),
    allowLiveDev,
    hasOpenAiKey,
    inputTokenPriceUsd: parsePrice(env.STUDIO_OS_AI_INPUT_TOKEN_PRICE_USD),
    outputTokenPriceUsd: parsePrice(env.STUDIO_OS_AI_OUTPUT_TOKEN_PRICE_USD),
    maxInputChars: parseIntEnv(env.STUDIO_OS_AI_MAX_INPUT_CHARS, 12_000, 500, 50_000),
  };
}

export function studioAiIsUsable(cfg: StudioAiConfig = loadStudioAiConfig()) {
  return cfg.enabled && cfg.provider !== "disabled";
}
