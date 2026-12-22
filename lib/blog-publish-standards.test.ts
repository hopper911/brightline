import { describe, expect, it } from "vitest";
import {
  evaluateBlogPublishStandards,
  isUsableBlogCoverImage,
  meetsPublicJournalIndexStandards,
  meetsPublicTravelIndexStandards,
} from "@/lib/blog-publish-standards";

describe("blog publish standards", () => {
  it("rejects empty and video covers", () => {
    expect(isUsableBlogCoverImage("")).toBe(false);
    expect(isUsableBlogCoverImage("mirotech/product/web_video/a.mp4")).toBe(false);
    expect(
      isUsableBlogCoverImage("/api/media/public?key=portfolio%2Farc%2Fweb_full%2Fa.webp")
    ).toBe(true);
    expect(isUsableBlogCoverImage("journal/import/erny/01.webp")).toBe(true);
  });

  it("blocks publish without cover/excerpt/body", () => {
    const result = evaluateBlogPublishStandards({
      title: "Test",
      slug: "test-post",
      excerpt: "short",
      body: "too short",
      coverImageUrl: "",
      status: "DRAFT",
      format: "journal",
      editorialSections: [],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("allows a complete journal post", () => {
    const result = evaluateBlogPublishStandards({
      title: "Lunch at Twin Tails",
      slug: "lunch-at-twin-tails",
      excerpt: "A quiet lunch story from the city — light, plates, and conversation.",
      body: "A longer body that explains the shoot, the room, and why the frames matter for the journal.",
      coverImageUrl: "portfolio/arc/web_full/arc-260324-15.webp",
      status: "DRAFT",
      format: "journal",
      editorialSections: [],
    });
    expect(result.ok).toBe(true);
  });

  it("allows publish when editorial sections supply story content", () => {
    const result = evaluateBlogPublishStandards({
      title: "Systems essay",
      slug: "systems-essay",
      excerpt: "A short excerpt that clears the twenty-four character bar.",
      body: "",
      coverImageUrl: "portfolio/arc/web_full/arc-260324-15.webp",
      status: "DRAFT",
      format: "journal",
      editorialSections: [
        {
          id: "es1",
          kind: "text",
          heading: "Introduction",
          guidance: "Internal only",
          body: "Enough editorial body copy in a section to clear the forty character story requirement.",
          quote: "",
          quoteAttribution: "",
          images: [],
          collapsed: false,
        },
      ],
    });
    expect(result.ok).toBe(true);
  });

  it("blocks publish when editorial sections only have images and no prose", () => {
    const result = evaluateBlogPublishStandards({
      title: "Image only",
      slug: "image-only",
      excerpt: "A short excerpt that clears the twenty-four character bar.",
      body: "",
      coverImageUrl: "portfolio/arc/web_full/arc-260324-15.webp",
      status: "DRAFT",
      format: "journal",
      editorialSections: [
        {
          id: "es1",
          kind: "image",
          heading: "Gallery",
          guidance: "Internal",
          body: "",
          quote: "",
          quoteAttribution: "",
          images: [
            {
              id: "i1",
              url: "portfolio/arc/web_full/arc-260324-15.webp",
              alt: "x",
              caption: "",
            },
          ],
          collapsed: false,
        },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.checks.find((c) => c.id === "body")?.ok).toBe(false);
  });

  it("keeps incomplete published posts off the public index", () => {
    expect(
      meetsPublicJournalIndexStandards({
        status: "PUBLISHED",
        showInJournal: true,
        format: "journal",
        title: "Food",
        slug: "food",
        coverImageUrl: "",
      })
    ).toBe(false);
  });

  it("keeps incomplete travel posts off /travel", () => {
    expect(
      meetsPublicTravelIndexStandards({
        status: "PUBLISHED",
        showInTravel: true,
        format: "travel",
        title: "Twin Tails",
        slug: "twin-tails-2",
        coverImageUrl: "",
      })
    ).toBe(false);
  });
});
