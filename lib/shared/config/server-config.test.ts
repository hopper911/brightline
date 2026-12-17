import { describe, expect, it } from "vitest";
import { loadServerConfig, requireDatabaseUrl } from "./server-config";
import { AppError } from "@/lib/shared/errors/app-error";

describe("server-config", () => {
  it("loads without requiring optional integrations", () => {
    const cfg = loadServerConfig({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://local/test",
    } as NodeJS.ProcessEnv);
    expect(cfg.hasDatabaseUrl).toBe(true);
    expect(cfg.optional.openai).toBe(false);
    expect(cfg.studioAi.enabled).toBe(false);
    expect(cfg.studioAi.provider).toBe("disabled");
  });

  it("requireDatabaseUrl throws configuration error when missing", () => {
    expect(() => requireDatabaseUrl({} as NodeJS.ProcessEnv)).toThrow(AppError);
  });
});
