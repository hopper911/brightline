import { describe, expect, it, vi } from "vitest";
import { createLogger, sanitizeLogMeta } from "./logger";

describe("logger sanitization", () => {
  it("redacts secrets and signed urls", () => {
    const clean = sanitizeLogMeta({
      token: "abc",
      ok: "value",
      url: "https://example.com/?X-Amz-Signature=deadbeef",
    });
    expect(clean.token).toBe("[REDACTED]");
    expect(clean.ok).toBe("value");
    expect(clean.url).toBe("[REDACTED_URL]");
  });

  it("emits json without secrets", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    createLogger({ module: "test", correlationId: "c1" }).info("op", {
      password: "nope",
    });
    expect(spy).toHaveBeenCalled();
    const payload = String(spy.mock.calls[0]?.[0] ?? "");
    expect(payload).toContain("[REDACTED]");
    expect(payload).not.toContain("nope");
    spy.mockRestore();
  });
});
