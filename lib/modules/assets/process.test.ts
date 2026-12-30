import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { processSourceImage } from "./process";

async function makeJpeg(width: number, height: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 40, g: 40, b: 40 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

describe("processSourceImage", () => {
  it("preserves aspect and caps long edge without upscaling", async () => {
    const source = await makeJpeg(1200, 800);
    const result = await processSourceImage(source);
    expect(result.width).toBe(1200);
    expect(result.height).toBe(800);
    expect(result.contentSha256).toHaveLength(64);

    const thumb = result.derivatives.find((d) => d.kind === "THUMB")!;
    const web = result.derivatives.find((d) => d.kind === "WEB_FULL")!;
    expect(thumb.width).toBeLessThanOrEqual(800);
    expect(web.width).toBeLessThanOrEqual(1200); // no upscale beyond source
    expect(web.width).toBe(1200);
    expect(thumb.contentType).toBe("image/webp");
    expect(web.contentType).toBe("image/webp");
  });

  it("does not enlarge small sources past native size", async () => {
    const source = await makeJpeg(400, 300);
    const result = await processSourceImage(source);
    const web = result.derivatives.find((d) => d.kind === "WEB_FULL")!;
    expect(web.width).toBeLessThanOrEqual(400);
    expect(web.height).toBeLessThanOrEqual(300);
  });
});
