import { describe, expect, it } from "vitest";
import {
  annotateHygieneFields,
  collectKeysFromUnknown,
  duplicateStem,
  groupDuplicateByEtag,
  groupDuplicateKeys,
  isHeavyObject,
  looksLikeR2Key,
  quarantineTargetKey,
} from "./admin-r2-hygiene";

describe("admin-r2-hygiene", () => {
  it("stems ignore thumb suffix and sort prefixes", () => {
    expect(duplicateStem("01_hero-thumb.webp")).toBe("hero");
    expect(duplicateStem("arc-260811-02.webp")).toBe("arc-260811-02");
  });

  it("does not treat a full+thumb pair as a duplicate", () => {
    const groups = groupDuplicateKeys([
      { key: "portfolio/arc/web_full/arc-260811-01.webp", size: 100 },
      { key: "portfolio/arc/web_thumb/arc-260811-01.webp", size: 20 },
    ]);
    expect(groups).toEqual([]);
  });

  it("groups same stem in different folders", () => {
    const groups = groupDuplicateKeys([
      { key: "portfolio/arc/web_full/hero.webp", size: 100 },
      { key: "work/architecture/hero.webp", size: 90 },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.keys).toHaveLength(2);
  });

  it("flags heavy images and videos", () => {
    expect(isHeavyObject("a/b.jpg", 2 * 1024 * 1024)).toBe(true);
    expect(isHeavyObject("a/b.webp", 400_000)).toBe(false);
    expect(isHeavyObject("a/b.mp4", 20 * 1024 * 1024)).toBe(true);
    expect(isHeavyObject("a/b.mp4", 5 * 1024 * 1024)).toBe(false);
    expect(isHeavyObject("a/b.pdf", 9 * 1024 * 1024)).toBe(true);
  });

  it("extracts R2 keys from nested JSON", () => {
    const out = new Set<string>();
    collectKeysFromUnknown(
      { pillars: [{ coverImageKey: "site/covers/a.webp" }], skip: "https://x.com/y" },
      out
    );
    expect(out.has("site/covers/a.webp")).toBe(true);
    expect(out.size).toBe(1);
  });

  it("rejects URLs as keys", () => {
    expect(looksLikeR2Key("https://example.com/a.webp")).toBe(false);
    expect(looksLikeR2Key("portfolio/arc/web_full/a.webp")).toBe(true);
  });

  it("groups same ETag as byte duplicates", () => {
    const groups = groupDuplicateByEtag([
      { key: "portfolio/arc/web_full/a.webp", size: 100, etag: '"abc"' },
      { key: "work/copy/a.webp", size: 100, etag: "abc" },
      { key: "work/other.webp", size: 50, etag: "xyz" },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.keys).toHaveLength(2);
    expect(groups[0]?.etag).toBe("abc");
  });

  it("annotates heavy, orphan, and stem dupes for a folder page", () => {
    const referenced = new Set(["portfolio/arc/web_full/live.webp"]);
    const map = annotateHygieneFields(
      [
        { key: "portfolio/arc/web_full/live.webp", size: 100_000, etag: "a" },
        { key: "portfolio/arc/web_full/orphan.webp", size: 2 * 1024 * 1024, etag: "b" },
        { key: "work/architecture/live.webp", size: 90_000, etag: "c" },
      ],
      referenced
    );
    expect(map.get("portfolio/arc/web_full/live.webp")?.used).toBe(true);
    expect(map.get("portfolio/arc/web_full/orphan.webp")?.orphan).toBe(true);
    expect(map.get("portfolio/arc/web_full/orphan.webp")?.heavy).toBe(true);
    expect(map.get("portfolio/arc/web_full/live.webp")?.duplicateInFolder).toBe(true);
    expect(map.get("work/architecture/live.webp")?.duplicateGroupSize).toBe(2);
  });

  it("marks thumb of live full as pairOfLive not orphan", () => {
    const referenced = new Set(["portfolio/arc/web_full/a.webp"]);
    const map = annotateHygieneFields(
      [
        { key: "portfolio/arc/web_full/a.webp", size: 100_000, etag: "a" },
        { key: "portfolio/arc/web_thumb/a.webp", size: 20_000, etag: "b" },
      ],
      referenced
    );
    expect(map.get("portfolio/arc/web_thumb/a.webp")?.pairOfLive).toBe(true);
    expect(map.get("portfolio/arc/web_thumb/a.webp")?.orphan).toBe(false);
  });

  it("builds quarantine keys under dated trash prefix", () => {
    expect(quarantineTargetKey("portfolio/arc/web_full/a.webp", new Date("2026-11-30T12:00:00Z"))).toBe(
      "_trash/2026-11-30/portfolio/arc/web_full/a.webp"
    );
    expect(
      quarantineTargetKey("_trash/2026-11-29/portfolio/arc/web_full/a.webp", new Date("2026-11-30T12:00:00Z"))
    ).toBe("_trash/2026-11-30/portfolio/arc/web_full/a.webp");
  });
});
