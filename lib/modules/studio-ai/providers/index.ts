import { loadStudioAiConfig } from "../config";
import { disabledProvider } from "./disabled";
import { mockProvider } from "./mock";
import type { StudioAiProvider } from "./types";

export type { StudioAiProvider, ProviderResult } from "./types";

export function resolveStudioAiProvider(
  cfg = loadStudioAiConfig()
): StudioAiProvider {
  if (!cfg.enabled || cfg.provider === "disabled") return disabledProvider;
  if (cfg.provider === "openai") {
    // Lazy require — avoid loading openai SDK during mock/unit collect (FS errno -11).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { openaiProvider } = require("./openai") as typeof import("./openai");
    return openaiProvider;
  }
  return mockProvider;
}
