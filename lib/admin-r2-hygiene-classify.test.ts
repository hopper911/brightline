import { describe, expect, it } from "vitest";
import {
  allPairCandidates,
  backgroundPairKeys,
  classifyMediaBatch,
  qualityPairKey,
} from "./admin-r2-hygiene-classify";

describe("admin-r2-hygiene-classify", () => {
  it("maps full/thumb and video/poster pairs", () => {
    expect(qualityPairKey("portfolio/arc/web_full/a.webp")).toBe(
      "portfolio/arc/web_thumb/a.webp"
    );
    expect(qualityPairKey("portfolio/arc/web_video/clip.mp4")).toBe(
      "portfolio/arc/web_video/clip-poster.webp"
    );
  });

  it("maps background ladder siblings", () => {
    const keys = backgroundPairKeys("site/backgrounds/web/hero.webp");
    expect(keys).toContain("site/backgrounds/full/hero.webp");
    expect(keys).toContain("site/backgrounds/posters/hero.webp");
    expect(allPairCandidates("site/backgrounds/posters/hero.webp")).toContain(
      "site/backgrounds/web/hero.webp"
    );
  });

  it("marks thumb of live full as pair_of_live", () => {
    const { byKey, counts } = classifyMediaBatch([
      {
        key: "portfolio/arc/web_full/a.webp",
        size: 100_000,
        etag: "aaa",
        referenced: true,
      },
      {
        key: "portfolio/arc/web_thumb/a.webp",
        size: 20_000,
        etag: "bbb",
        referenced: false,
      },
    ]);
    expect(byKey.get("portfolio/arc/web_thumb/a.webp")?.class).toBe("pair_of_live");
    expect(counts.pair_of_live).toBe(1);
    expect(counts.actionableOrphans).toBe(0);
  });

  it("auto-quarantines same-bytes extras of live keys", () => {
    const { byKey, counts } = classifyMediaBatch([
      {
        key: "portfolio/arc/web_full/a.webp",
        size: 100_000,
        etag: "same",
        referenced: true,
      },
      {
        key: "tmp/copy/a.webp",
        size: 100_000,
        etag: "same",
        referenced: false,
      },
    ]);
    expect(byKey.get("tmp/copy/a.webp")?.class).toBe("etag_extra_safe");
    expect(counts.autoQuarantine).toBe(1);
  });

  it("auto-quarantines tiny corrupt unreferenced media", () => {
    const { byKey } = classifyMediaBatch([
      {
        key: "portfolio/cam/web_full/broken.webp",
        size: 44,
        etag: "x",
        referenced: false,
      },
    ]);
    expect(byKey.get("portfolio/cam/web_full/broken.webp")?.class).toBe(
      "tiny_corrupt_safe"
    );
  });

  it("flags same-stem non-pair copies for review", () => {
    const { byKey, counts } = classifyMediaBatch([
      {
        key: "portfolio/arc/web_full/hero.webp",
        size: 100_000,
        etag: "a",
        referenced: true,
      },
      {
        key: "work/architecture/hero.webp",
        size: 90_000,
        etag: "b",
        referenced: false,
      },
    ]);
    expect(byKey.get("work/architecture/hero.webp")?.class).toBe("stem_extra_review");
    expect(counts.actionableOrphans).toBe(1);
  });

  it("flags true orphans and reorg candidates", () => {
    const { byKey } = classifyMediaBatch([
      {
        key: "portfolio/arc/web_full/lonely.webp",
        size: 50_000,
        etag: "z",
        referenced: false,
      },
      {
        key: "portfolio/arc/web_full/move-me.webp",
        size: 50_000,
        etag: "y",
        referenced: false,
        hasProposedMove: true,
        moveBlocked: false,
      },
    ]);
    expect(byKey.get("portfolio/arc/web_full/lonely.webp")?.class).toBe(
      "true_orphan_review"
    );
    expect(byKey.get("portfolio/arc/web_full/move-me.webp")?.class).toBe(
      "reorg_candidate"
    );
  });

  it("protects dismissed and trash keys", () => {
    const { byKey } = classifyMediaBatch(
      [
        {
          key: "_trash/2026-11-30/old.webp",
          size: 10,
          referenced: false,
        },
        {
          key: "portfolio/arc/web_full/skip.webp",
          size: 50_000,
          referenced: false,
        },
      ],
      { dismissed: new Set(["portfolio/arc/web_full/skip.webp"]) }
    );
    expect(byKey.get("_trash/2026-11-30/old.webp")?.class).toBe("protected");
    expect(byKey.get("portfolio/arc/web_full/skip.webp")?.class).toBe("protected");
  });
});
