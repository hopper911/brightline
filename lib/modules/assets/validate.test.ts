import { describe, expect, it } from "vitest";
import path from "node:path";
import {
  assertAllowedImageMime,
  assertSafeSourcePath,
  assertSourceSize,
  detectMimeFromMagic,
  extensionAllowed,
} from "./validate";
import { AppError } from "@/lib/shared/errors/app-error";
import { MAX_SOURCE_BYTES } from "./derivatives";

describe("asset validate", () => {
  it("accepts jpeg magic", () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
    expect(detectMimeFromMagic(buf)).toBe("image/jpeg");
    expect(assertAllowedImageMime("image/jpeg")).toBe("image/jpeg");
  });

  it("rejects svg/html mime", () => {
    expect(() => assertAllowedImageMime("image/svg+xml")).toThrow(AppError);
    expect(() => assertAllowedImageMime("text/html")).toThrow(AppError);
  });

  it("rejects path traversal", () => {
    const root = "/tmp/studio-os-export";
    expect(() =>
      assertSafeSourcePath(root, path.join(root, "..", "etc", "passwd"))
    ).toThrow(AppError);
  });

  it("rejects oversized sources", () => {
    expect(() => assertSourceSize(MAX_SOURCE_BYTES + 1)).toThrow(AppError);
  });

  it("allows supported extensions only", () => {
    expect(extensionAllowed("a.JPG")).toBe(true);
    expect(extensionAllowed("a.webp")).toBe(true);
    expect(extensionAllowed("a.gif")).toBe(false);
    expect(extensionAllowed("a.svg")).toBe(false);
  });
});
