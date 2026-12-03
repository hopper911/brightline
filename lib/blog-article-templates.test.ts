import { describe, expect, it } from "vitest";
import {
  BLOG_ARTICLE_STARTER_PRESETS,
  BLOG_ARTICLE_SYSTEM_TEMPLATES,
  blankTemplateStore,
  createBlogPostFromPreset,
  createBlogPostFromTemplate,
  findTemplateByKey,
  mergeSeedIntoStore,
  normalizeTemplateStore,
} from "@/lib/blog-article-templates";
import { normalizeBlogPost } from "@/lib/blog-post-model";

describe("blog article templates", () => {
  it("seeds 13 system templates including Blank", () => {
    const store = blankTemplateStore();
    expect(store.categories).toHaveLength(5);
    expect(store.templates).toHaveLength(13);
    expect(store.templates.some((t) => t.key === "E01" && t.sections.length === 0)).toBe(true);
    expect(BLOG_ARTICLE_SYSTEM_TEMPLATES).toHaveLength(13);
  });

  it("mergeSeedIntoStore is idempotent and restores missing system keys", () => {
    const once = mergeSeedIntoStore(blankTemplateStore());
    const twice = mergeSeedIntoStore(once);
    expect(twice.templates.map((t) => t.key).sort()).toEqual(
      once.templates.map((t) => t.key).sort()
    );

    const stripped = normalizeTemplateStore({
      categories: once.categories,
      templates: once.templates.filter((t) => t.key !== "A01"),
    });
    expect(stripped.templates.some((t) => t.key === "A01")).toBe(true);
  });

  it("createBlogPostFromTemplate copies independent sections", () => {
    const store = blankTemplateStore();
    const template = findTemplateByKey(store, "A03")!;
    const post = createBlogPostFromTemplate({
      template,
      title: "Everything Is a System",
      collection: "Systems of Clarity",
    });
    expect(post.status).toBe("DRAFT");
    expect(post.sourceTemplateKey).toBe("A03");
    expect(post.collection).toBe("Systems of Clarity");
    expect(post.editorialSections).toHaveLength(template.sections.length);
    expect(post.editorialSections.every((s) => s.body === "" && s.guidance)).toBe(true);
    // Mutating the draft section must not change the template def
    post.editorialSections[0]!.heading = "Changed";
    expect(template.sections[0]!.heading).not.toBe("Changed");
  });

  it("image blocks copy starter images into independent draft sections", () => {
    const store = blankTemplateStore();
    const template = findTemplateByKey(store, "B01")!;
    const withGallery = {
      ...template,
      sections: [
        ...template.sections,
        {
          id: "sec_gallery_block",
          key: "visual_gallery",
          heading: "Visual Gallery",
          guidance: "Lead frames for the essay.",
          sortOrder: template.sections.length,
          kind: "image" as const,
          images: [
            {
              id: "tpl_img_1",
              url: "site/blog/templates/sample.webp",
              alt: "Sample frame",
              caption: "Starter caption",
            },
          ],
        },
      ],
    };
    const post = createBlogPostFromTemplate({
      template: withGallery,
      title: "Visual study",
    });
    const imageSection = post.editorialSections.find((s) => s.kind === "image");
    expect(imageSection).toBeTruthy();
    expect(imageSection!.images).toHaveLength(1);
    expect(imageSection!.images[0]!.url).toBe("site/blog/templates/sample.webp");
    expect(imageSection!.images[0]!.id).not.toBe("tpl_img_1");
    imageSection!.images[0]!.caption = "Changed in draft";
    expect(withGallery.sections.at(-1)!.images[0]!.caption).toBe("Starter caption");
  });

  it("presets create drafts with overridden headings", () => {
    const store = blankTemplateStore();
    const preset = BLOG_ARTICLE_STARTER_PRESETS[0]!;
    const post = createBlogPostFromPreset(store, preset)!;
    expect(post.title).toBe(preset.title);
    expect(post.collection).toBe(preset.collection);
    expect(post.editorialSections.map((s) => s.heading)).toEqual(preset.sectionHeadings);
  });

  it("normalizeBlogPost defaults new fields for legacy posts", () => {
    const post = normalizeBlogPost({
      id: "legacy",
      title: "Legacy",
      slug: "legacy",
      excerpt: "x",
      body: "y",
      status: "DRAFT",
    });
    expect(post).not.toBeNull();
    expect(post!.editorialSections).toEqual([]);
    expect(post!.subtitle).toBe("");
    expect(post!.collection).toBe("");
    expect(post!.relatedPostIds).toEqual([]);
    expect(post!.sourceTemplateKey).toBe("");
  });

  it("public content helpers ignore guidance-only placeholders", async () => {
    const { editorialSectionHasPublicContent, hasPublicEditorialSections } = await import(
      "@/lib/blog-post-model"
    );
    const empty = {
      id: "1",
      heading: "Introduction",
      guidance: "Write the intro — internal only",
      body: "",
      quote: "",
      quoteAttribution: "",
      images: [],
      kind: "text" as const,
      collapsed: false,
    };
    expect(editorialSectionHasPublicContent(empty)).toBe(false);
    expect(hasPublicEditorialSections([empty])).toBe(false);
    expect(
      editorialSectionHasPublicContent({
        ...empty,
        body: "Public paragraph that should render.",
      })
    ).toBe(true);
  });

  it("rejects forged isSystem and archived flags on system templates", () => {
    const forged = normalizeTemplateStore({
      categories: [],
      templates: [
        {
          id: "evil",
          key: "CUSTOM_EVIL",
          name: "Forged",
          description: "",
          categoryKey: "general",
          icon: "file",
          sections: [],
          isSystem: true,
          archived: false,
        },
        {
          id: "a01",
          key: "A01",
          name: "Design Philosophy",
          description: "x",
          categoryKey: "design_systems",
          icon: "compass",
          sections: [{ id: "1", key: "introduction", heading: "Introduction", guidance: "g", sortOrder: 0 }],
          isSystem: true,
          archived: true,
        },
      ],
    });
    const custom = forged.templates.find((t) => t.key === "CUSTOM_EVIL")!;
    expect(custom.isSystem).toBe(false);
    const a01 = forged.templates.find((t) => t.key === "A01")!;
    expect(a01.isSystem).toBe(true);
    expect(a01.archived).toBe(false);
  });
});
