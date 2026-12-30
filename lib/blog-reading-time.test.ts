import { describe, expect, it } from "vitest";
import { blankBlogPost } from "@/lib/blog-post-model";
import {
  countBlogReadingWords,
  estimateBlogReadingMinutes,
  formatBlogReadingTime,
} from "@/lib/blog-reading-time";

describe("blog reading time", () => {
  it("returns 0 minutes for an empty untitled shell", () => {
    const post = blankBlogPost("");
    post.title = "";
    expect(countBlogReadingWords(post)).toBe(0);
    expect(estimateBlogReadingMinutes(post)).toBe(0);
    expect(formatBlogReadingTime(0)).toBe("");
  });

  it("floors short prose to 1 minute", () => {
    const post = blankBlogPost("Short");
    post.excerpt = "A few words only.";
    expect(countBlogReadingWords(post)).toBeGreaterThan(0);
    expect(countBlogReadingWords(post)).toBeLessThan(200);
    expect(estimateBlogReadingMinutes(post)).toBe(1);
    expect(formatBlogReadingTime(1)).toBe("1 min read");
  });

  it("counts editorial body and quotes but skips guidance", () => {
    const post = blankBlogPost("Systems");
    post.editorialSections = [
      {
        id: "sec_1",
        heading: "Observation",
        guidance: "Do not count this guidance text at all ever please ignore",
        body: "One two three four five six seven eight nine ten.",
        quote: "Eleven twelve.",
        quoteAttribution: "Author",
        images: [],
        kind: "text",
        collapsed: false,
      },
    ];
    const words = countBlogReadingWords(post);
    expect(words).toBe(
      countBlogReadingWords({
        ...post,
        editorialSections: [
          {
            ...post.editorialSections[0],
            guidance: "",
          },
        ],
      })
    );
    expect(words).toBeGreaterThanOrEqual(14);
  });

  it("estimates multiple minutes for long editorial content", () => {
    const post = blankBlogPost("Long essay");
    const chunk = Array.from({ length: 50 }, () => "word").join(" ");
    post.editorialSections = [
      {
        id: "sec_long",
        heading: "Exploration",
        guidance: "ignored",
        body: Array.from({ length: 5 }, () => chunk).join(" "),
        quote: "",
        quoteAttribution: "",
        images: [],
        kind: "text",
        collapsed: false,
      },
    ];
    const words = countBlogReadingWords(post);
    expect(words).toBeGreaterThan(200);
    expect(estimateBlogReadingMinutes(post)).toBe(Math.ceil(words / 200));
    expect(formatBlogReadingTime(3)).toBe("3 min read");
  });
});
