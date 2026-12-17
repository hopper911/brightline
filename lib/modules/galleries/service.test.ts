import { describe, expect, it } from "vitest";
import { sanitizeClientText, generateAccessCode } from "./sanitize";
import { isStudioOsDevAssetKey } from "@/lib/modules/assets/keys";
import { canReadResource } from "@/lib/shared/authz/roles";

describe("gallery sanitize + access", () => {
  it("sanitizes client feedback", () => {
    expect(sanitizeClientText("<b>hi</b> & more", 100)).toBe("hi & more");
    expect(sanitizeClientText("x".repeat(50), 10)?.length).toBe(10);
  });

  it("generates access codes", () => {
    expect(generateAccessCode().length).toBe(8);
  });
});

describe("authz cross-gallery", () => {
  it("denies client reading another gallery", () => {
    expect(
      canReadResource(
        { role: "client", galleryId: "gal_a" },
        { type: "gallery", galleryId: "gal_b" }
      )
    ).toBe(false);
  });
});

describe("local delivery key guard", () => {
  it("rejects path traversal keys", () => {
    expect(isStudioOsDevAssetKey("studio-os/dev/../etc/passwd")).toBe(false);
    expect(isStudioOsDevAssetKey("studio-os/dev/projects/a/assets/b/source")).toBe(true);
  });
});
