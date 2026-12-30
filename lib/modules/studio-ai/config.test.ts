import { describe, expect, it } from "vitest";
import { loadStudioAiConfig, studioAiIsUsable } from "./config";

describe("studio-ai config", () => {
  it("defaults to disabled when feature flag off", () => {
    const cfg = loadStudioAiConfig({} as unknown as NodeJS.ProcessEnv);
    expect(cfg.enabled).toBe(false);
    expect(cfg.provider).toBe("disabled");
    expect(studioAiIsUsable(cfg)).toBe(false);
  });

  it("uses mock when enabled without live gate", () => {
    const cfg = loadStudioAiConfig({
      STUDIO_OS_AI_ENABLED: "1",
      STUDIO_OS_AI_PROVIDER: "openai",
      OPENAI_API_KEY: "sk-test",
    } as unknown as NodeJS.ProcessEnv);
    expect(cfg.enabled).toBe(true);
    expect(cfg.provider).toBe("mock");
  });

  it("allows openai only with live gate + key", () => {
    const cfg = loadStudioAiConfig({
      STUDIO_OS_AI_ENABLED: "1",
      STUDIO_OS_AI_PROVIDER: "openai",
      STUDIO_OS_AI_ALLOW_LIVE_DEV: "1",
      OPENAI_API_KEY: "sk-test",
      STUDIO_OS_AI_MODEL: "gpt-test",
    } as unknown as NodeJS.ProcessEnv);
    expect(cfg.provider).toBe("openai");
    expect(cfg.model).toBe("gpt-test");
  });
});
