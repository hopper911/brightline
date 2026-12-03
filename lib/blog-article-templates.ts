/**
 * Editorial article template library — reusable section definitions for journal drafts.
 * Stored in SiteSetting `blog_article_templates:v1` (same pattern as blog posts).
 * Client-safe types and pure helpers live here; DB IO is in blog-article-templates-store.ts.
 */

import {
  blankBlogPost,
  cleanVideoPosterUrl,
  type BlogEditorialSection,
  type BlogEditorialSectionImage,
  type BlogPost,
} from "@/lib/blog-post-model";

export type BlogArticleTemplateCategory = {
  id: string;
  key: string;
  name: string;
  sortOrder: number;
};

/** Text prose section vs dedicated image/gallery block in a template. */
export type BlogArticleTemplateSectionKind = "text" | "image";

export type BlogArticleTemplateSectionDef = {
  id: string;
  key: string;
  heading: string;
  guidance: string;
  sortOrder: number;
  /** Defaults to text for legacy template defs. */
  kind: BlogArticleTemplateSectionKind;
  /** Starter images for image blocks (copied into drafts; independent after create). */
  images: BlogEditorialSectionImage[];
};

export type BlogArticleTemplate = {
  id: string;
  key: string;
  name: string;
  description: string;
  categoryKey: string;
  icon: string;
  sections: BlogArticleTemplateSectionDef[];
  isSystem: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BlogArticleTemplateStore = {
  categories: BlogArticleTemplateCategory[];
  templates: BlogArticleTemplate[];
};

export type BlogArticleStarterPreset = {
  id: string;
  title: string;
  templateKey: string;
  collection: string;
  /** Override headings (same length/order as template sections when provided). */
  sectionHeadings: string[];
  description: string;
};

const SEED_EPOCH = "2026-08-01T00:00:00.000Z";

function newId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function section(
  key: string,
  heading: string,
  guidance: string,
  sortOrder: number,
  kind: BlogArticleTemplateSectionKind = "text"
): BlogArticleTemplateSectionDef {
  return {
    id: `sec_${key}`,
    key,
    heading,
    guidance,
    sortOrder,
    kind,
    images: [],
  };
}

export function blankImageBlockSectionDef(
  heading = "Image gallery",
  sortOrder = 0
): BlogArticleTemplateSectionDef {
  return {
    id: newId("sec"),
    key: slugifyKey(heading) || `image_${sortOrder + 1}`,
    heading,
    guidance: "Add photographs or diagrams for this visual block.",
    sortOrder,
    kind: "image",
    images: [],
  };
}

function cleanTemplateSectionImages(value: unknown): BlogEditorialSectionImage[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const url = cleanVideoPosterUrl(row.url);
      if (!url) return null;
      return {
        id: cleanString(row.id) || newId("esi"),
        url,
        alt: cleanString(row.alt),
        caption: cleanString(row.caption),
      };
    })
    .filter((item): item is BlogEditorialSectionImage => Boolean(item))
    .slice(0, 24);
}

function systemTemplate(input: {
  key: string;
  name: string;
  description: string;
  categoryKey: string;
  icon: string;
  sections: Array<{ key: string; heading: string; guidance: string }>;
}): BlogArticleTemplate {
  return {
    id: `tpl_${input.key.toLowerCase()}`,
    key: input.key,
    name: input.name,
    description: input.description,
    categoryKey: input.categoryKey,
    icon: input.icon,
    sections: input.sections.map((s, i) => section(s.key, s.heading, s.guidance, i)),
    isSystem: true,
    archived: false,
    createdAt: SEED_EPOCH,
    updatedAt: SEED_EPOCH,
  };
}

export const BLOG_ARTICLE_TEMPLATE_CATEGORIES: BlogArticleTemplateCategory[] = [
  { id: "cat_design_systems", key: "design_systems", name: "Design & Systems", sortOrder: 0 },
  { id: "cat_photography", key: "photography", name: "Photography & Visual Culture", sortOrder: 1 },
  {
    id: "cat_human_experience",
    key: "human_experience",
    name: "Human Experience",
    sortOrder: 2,
  },
  { id: "cat_technology", key: "technology", name: "Technology & Innovation", sortOrder: 3 },
  { id: "cat_general", key: "general", name: "General", sortOrder: 4 },
];

export const BLOG_ARTICLE_SYSTEM_TEMPLATES: BlogArticleTemplate[] = [
  systemTemplate({
    key: "A01",
    name: "Design Philosophy",
    description: "Argue a design worldview from observation through principles and implications.",
    categoryKey: "design_systems",
    icon: "compass",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Set the stakes and frame the question." },
      { key: "observation", heading: "The Observation", guidance: "Describe what you noticed in the wild." },
      { key: "central_argument", heading: "Central Argument", guidance: "State the thesis clearly." },
      { key: "principles", heading: "Design Principles", guidance: "List the principles that follow." },
      { key: "examples", heading: "Supporting Examples", guidance: "Show concrete cases that prove the point." },
      {
        key: "implications",
        heading: "Practical Implications",
        guidance: "Explain what practitioners should do differently.",
      },
      { key: "conclusion", heading: "Conclusion", guidance: "Close with a durable takeaway." },
    ],
  }),
  systemTemplate({
    key: "A02",
    name: "Product Case Study",
    description: "Document a product design engagement from problem through lessons learned.",
    categoryKey: "design_systems",
    icon: "briefcase",
    sections: [
      { key: "overview", heading: "Project Overview", guidance: "Who, what, when, and the brief." },
      { key: "problem", heading: "Problem Statement", guidance: "Define the user and business problem." },
      { key: "research", heading: "Research and Discovery", guidance: "Summarize methods and insights." },
      { key: "strategy", heading: "Design Strategy", guidance: "Explain the approach and constraints." },
      { key: "process", heading: "Design Process", guidance: "Walk through key phases and decisions." },
      {
        key: "solution",
        heading: "Proposed or Implemented Solution",
        guidance: "Describe the outcome with visuals where possible.",
      },
      {
        key: "results",
        heading: "Results and Limitations",
        guidance: "Share outcomes honestly, including what did not work.",
      },
      { key: "lessons", heading: "Lessons Learned", guidance: "Capture transferable lessons." },
    ],
  }),
  systemTemplate({
    key: "A03",
    name: "Systems Thinking",
    description: "Explore invisible structure across domains and apply systems principles.",
    categoryKey: "design_systems",
    icon: "network",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Open with the systems lens." },
      { key: "observation", heading: "The Observation", guidance: "Name the pattern you noticed." },
      { key: "principles", heading: "Core Principles", guidance: "Define the organizing principles." },
      {
        key: "comparison",
        heading: "Cross-Disciplinary Comparison",
        guidance: "Compare physical, social, and digital systems.",
      },
      {
        key: "application",
        heading: "Practical Application",
        guidance: "Show how the principles apply in practice.",
      },
      { key: "takeaways", heading: "Key Takeaways", guidance: "Bullet the durable lessons." },
      { key: "conclusion", heading: "Conclusion", guidance: "Close the argument." },
    ],
  }),
  systemTemplate({
    key: "A04",
    name: "Design Analysis",
    description: "Analyze a designed artifact through context, form, function, and comparison.",
    categoryKey: "design_systems",
    icon: "scan",
    sections: [
      { key: "subject", heading: "Subject Overview", guidance: "Introduce the artifact or place." },
      { key: "context", heading: "Context", guidance: "Situate it historically and culturally." },
      { key: "visual", heading: "Visual Analysis", guidance: "Describe form, composition, and materials." },
      { key: "functional", heading: "Functional Analysis", guidance: "Explain how it works for people." },
      { key: "decisions", heading: "Design Decisions", guidance: "Call out intentional choices." },
      {
        key: "comparative",
        heading: "Comparative Examples",
        guidance: "Contrast with related designs.",
      },
      { key: "conclusion", heading: "Conclusion", guidance: "Summarize what the analysis reveals." },
    ],
  }),
  systemTemplate({
    key: "B01",
    name: "Photo Essay",
    description: "Build a visual narrative around a subject with supporting galleries.",
    categoryKey: "photography",
    icon: "camera",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Frame the essay’s intent." },
      { key: "subject", heading: "Subject and Context", guidance: "Who or what is being photographed." },
      {
        key: "primary",
        heading: "Primary Image Collection",
        guidance: "Lead images that carry the story.",
      },
      { key: "narrative", heading: "Visual Narrative", guidance: "Explain sequence and pacing." },
      {
        key: "approach",
        heading: "Photographic Approach",
        guidance: "Light, lens, access, and method.",
      },
      { key: "gallery", heading: "Supporting Gallery", guidance: "Secondary frames and details." },
      { key: "closing", heading: "Closing Reflection", guidance: "End with meaning, not inventory." },
    ],
  }),
  systemTemplate({
    key: "B02",
    name: "Architectural Study",
    description: "Study place through history, space, materials, light, and photography.",
    categoryKey: "photography",
    icon: "building",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Why this building or site." },
      { key: "location", heading: "Location and Context", guidance: "Place it geographically." },
      { key: "history", heading: "Historical Background", guidance: "Origin and evolution." },
      { key: "spatial", heading: "Spatial Analysis", guidance: "Plan, volume, circulation." },
      {
        key: "geometry",
        heading: "Geometry and Materials",
        guidance: "Structure, texture, and craft.",
      },
      { key: "light", heading: "Light and Composition", guidance: "How light shapes the reading." },
      { key: "study", heading: "Photographic Study", guidance: "The image sequence of the place." },
      { key: "conclusion", heading: "Conclusion", guidance: "What the study reveals." },
    ],
  }),
  systemTemplate({
    key: "B03",
    name: "Pattern & Heritage",
    description: "Trace ornament and pattern from historical observation to modern systems.",
    categoryKey: "photography",
    icon: "hexagon",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Open with the pattern question." },
      {
        key: "observation",
        heading: "Original Observation",
        guidance: "Where the pattern first appeared to you.",
      },
      { key: "history", heading: "Historical Context", guidance: "Cultural and craft lineage." },
      { key: "geometry", heading: "Geometric Analysis", guidance: "Rules, grids, and modules." },
      {
        key: "reconstruction",
        heading: "Pattern Reconstruction",
        guidance: "Rebuild or diagram the system.",
      },
      {
        key: "cultural",
        heading: "Cultural Significance",
        guidance: "Meaning beyond decoration.",
      },
      {
        key: "modern",
        heading: "Modern Design Comparison",
        guidance: "Connect to contemporary design systems.",
      },
      {
        key: "application",
        heading: "Practical Application",
        guidance: "How makers can use the lesson.",
      },
      { key: "conclusion", heading: "Conclusion", guidance: "Close the arc." },
    ],
  }),
  systemTemplate({
    key: "B04",
    name: "Field Notes",
    description: "Lightweight observational notes from a location with visual documentation.",
    categoryKey: "photography",
    icon: "notebook",
    sections: [
      { key: "location", heading: "Location", guidance: "Where you are writing from." },
      { key: "observation", heading: "Observation", guidance: "What stood out on site." },
      {
        key: "documentation",
        heading: "Visual Documentation",
        guidance: "Key frames and captions.",
      },
      {
        key: "context",
        heading: "Cultural or Historical Context",
        guidance: "Brief background that deepens the note.",
      },
      { key: "reflection", heading: "Personal Reflection", guidance: "Your response in the moment." },
      { key: "gallery", heading: "Image Gallery", guidance: "Supporting gallery from the field." },
    ],
  }),
  systemTemplate({
    key: "C01",
    name: "Experience & UX",
    description: "Connect lived experience and human behavior to product and service design.",
    categoryKey: "human_experience",
    icon: "users",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Frame the experience topic." },
      {
        key: "personal",
        heading: "Personal Experience",
        guidance: "Tell the story that sparked the insight.",
      },
      {
        key: "behavior",
        heading: "Understanding Human Behavior",
        guidance: "What people need, fear, or expect.",
      },
      {
        key: "mapping",
        heading: "Mapping the Experience",
        guidance: "Journey stages and touchpoints.",
      },
      { key: "friction", heading: "Identifying Friction", guidance: "Where the experience breaks." },
      { key: "ux", heading: "Connecting to UX", guidance: "Translate lessons into design practice." },
      { key: "lessons", heading: "Practical Lessons", guidance: "Actionable takeaways." },
      { key: "conclusion", heading: "Conclusion", guidance: "Close with a clear principle." },
    ],
  }),
  systemTemplate({
    key: "C02",
    name: "Personal Perspective",
    description: "A reflective essay from background through changed perspective and application.",
    categoryKey: "human_experience",
    icon: "pen",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Invite the reader into the arc." },
      { key: "background", heading: "Personal Background", guidance: "Context that shapes the view." },
      {
        key: "challenge",
        heading: "Experience or Challenge",
        guidance: "The turning experience.",
      },
      {
        key: "perspective",
        heading: "Change in Perspective",
        guidance: "What shifted and why.",
      },
      { key: "lessons", heading: "Lessons Learned", guidance: "Principles earned the hard way." },
      {
        key: "application",
        heading: "Professional Application",
        guidance: "How this shows up in the work.",
      },
      { key: "closing", heading: "Closing Reflection", guidance: "A quiet closing note." },
    ],
  }),
  systemTemplate({
    key: "D01",
    name: "Creative Experiment",
    description: "Log a creative hypothesis, method, observations, results, and next steps.",
    categoryKey: "technology",
    icon: "flask",
    sections: [
      { key: "introduction", heading: "Introduction", guidance: "Why run this experiment." },
      { key: "hypothesis", heading: "Hypothesis", guidance: "What you expected to learn." },
      {
        key: "tools",
        heading: "Tools and Methodology",
        guidance: "Stack, setup, and constraints.",
      },
      { key: "experiment", heading: "Experiment", guidance: "What you actually did." },
      { key: "observations", heading: "Observations", guidance: "What happened along the way." },
      { key: "results", heading: "Results", guidance: "Outcomes versus hypothesis." },
      { key: "limitations", heading: "Limitations", guidance: "What the experiment cannot claim." },
      { key: "next", heading: "Next Steps", guidance: "What to try next." },
    ],
  }),
  systemTemplate({
    key: "D02",
    name: "Build Journal",
    description: "Chronicle an ongoing build: objectives, architecture, challenges, and progress.",
    categoryKey: "technology",
    icon: "hammer",
    sections: [
      { key: "overview", heading: "Project Overview", guidance: "What you are building and why." },
      {
        key: "stage",
        heading: "Current Development Stage",
        guidance: "Where the project sits today.",
      },
      { key: "objectives", heading: "Objectives", guidance: "Near-term goals." },
      {
        key: "architecture",
        heading: "Architecture or Approach",
        guidance: "Technical or creative approach.",
      },
      { key: "implementation", heading: "Implementation", guidance: "What shipped in this entry." },
      { key: "challenges", heading: "Challenges", guidance: "Blockers and tradeoffs." },
      {
        key: "progress",
        heading: "Progress and Results",
        guidance: "Evidence of progress.",
      },
      { key: "next", heading: "Next Steps", guidance: "Immediate follow-ups." },
    ],
  }),
  systemTemplate({
    key: "E01",
    name: "Blank Article",
    description: "Start with no predefined sections — same as the classic journal draft.",
    categoryKey: "general",
    icon: "file",
    sections: [],
  }),
];

/** Stable keys that may carry `isSystem: true`. Anything else is always custom. */
export const BLOG_ARTICLE_SYSTEM_TEMPLATE_KEYS = new Set(
  BLOG_ARTICLE_SYSTEM_TEMPLATES.map((t) => t.key)
);

export const BLOG_ARTICLE_STARTER_PRESETS: BlogArticleStarterPreset[] = [
  {
    id: "preset_01",
    title: "Everything Is a System",
    templateKey: "A03",
    collection: "Systems of Clarity",
    description: "Systems Thinking starter with collection Systems of Clarity.",
    sectionHeadings: [
      "Introduction",
      "Seeing the Invisible Structure",
      "Principles of Organization",
      "Physical and Digital Systems",
      "Designing for Complexity",
      "Systems in Practice",
      "Conclusion",
    ],
  },
  {
    id: "preset_02",
    title: "What Hospitality Taught Me About UX",
    templateKey: "C01",
    collection: "Designed Experiences",
    description: "Experience & UX starter with collection Designed Experiences.",
    sectionHeadings: [
      "Introduction",
      "My Hospitality Background",
      "Experience Begins Before Arrival",
      "Understanding Human Behavior",
      "Designing the Customer Journey",
      "Removing Friction",
      "Designing for Failure",
      "Lessons for Product Designers",
      "Conclusion",
    ],
  },
  {
    id: "preset_03",
    title: "From Historical Ornament to Modern Design Systems",
    templateKey: "B03",
    collection: "The Language of Patterns",
    description: "Pattern & Heritage starter with collection The Language of Patterns.",
    sectionHeadings: [
      "Introduction",
      "The Original Observation",
      "Historical Context",
      "Geometric Analysis",
      "Repetition and Modularity",
      "Modern Design Systems",
      "Comparative Visual Study",
      "Lessons Across Centuries",
      "Conclusion",
    ],
  },
];

export function blankTemplateStore(): BlogArticleTemplateStore {
  return {
    categories: BLOG_ARTICLE_TEMPLATE_CATEGORIES.map((c) => ({ ...c })),
    templates: BLOG_ARTICLE_SYSTEM_TEMPLATES.map((t) => ({
      ...t,
      sections: t.sections.map((s) => ({ ...s })),
    })),
  };
}

export function blankEditorialSectionFromDef(
  def: Pick<BlogArticleTemplateSectionDef, "heading" | "guidance" | "key" | "kind" | "images">,
  headingOverride?: string
): BlogEditorialSection {
  const kind = def.kind === "image" ? "image" : "text";
  return {
    id: newId("es"),
    heading: headingOverride?.trim() || def.heading,
    guidance: def.guidance,
    body: "",
    quote: "",
    quoteAttribution: "",
    images: (def.images ?? []).map((img) => ({
      ...img,
      id: newId("esi"),
    })),
    kind,
    collapsed: false,
  };
}

export function blankEditorialSection(heading = "New section"): BlogEditorialSection {
  return {
    id: newId("es"),
    heading,
    guidance: "",
    body: "",
    quote: "",
    quoteAttribution: "",
    images: [],
    kind: "text",
    collapsed: false,
  };
}

export function cleanTemplateSectionDef(value: unknown): BlogArticleTemplateSectionDef | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const heading = cleanString(row.heading);
  if (!heading) return null;
  const kind: BlogArticleTemplateSectionKind = row.kind === "image" ? "image" : "text";
  return {
    id: cleanString(row.id) || newId("sec"),
    key: cleanString(row.key) || slugifyKey(heading),
    heading,
    guidance: typeof row.guidance === "string" ? row.guidance : cleanString(row.guidance),
    sortOrder: typeof row.sortOrder === "number" && Number.isFinite(row.sortOrder) ? row.sortOrder : 0,
    kind,
    images: cleanTemplateSectionImages(row.images),
  };
}

export function cleanBlogArticleTemplate(value: unknown): BlogArticleTemplate | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = cleanString(row.name);
  const key = cleanString(row.key);
  if (!name || !key) return null;
  const sections = Array.isArray(row.sections)
    ? row.sections
        .map(cleanTemplateSectionDef)
        .filter((s): s is BlogArticleTemplateSectionDef => Boolean(s))
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((s, i) => ({ ...s, sortOrder: i }))
    : [];
  const now = new Date().toISOString();
  const isSystemKey = BLOG_ARTICLE_SYSTEM_TEMPLATE_KEYS.has(key);
  return {
    id: cleanString(row.id) || newId("tpl"),
    key,
    name,
    description: cleanString(row.description),
    categoryKey: cleanString(row.categoryKey) || "general",
    icon: cleanString(row.icon) || "file",
    sections,
    // Never forge isSystem on custom keys; seed keys are always system.
    isSystem: isSystemKey,
    // System templates stay available for picker/presets — archive customs only.
    archived: isSystemKey ? false : row.archived === true,
    createdAt: cleanString(row.createdAt) || now,
    updatedAt: cleanString(row.updatedAt) || now,
  };
}

export function cleanTemplateCategory(value: unknown): BlogArticleTemplateCategory | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const key = cleanString(row.key);
  const name = cleanString(row.name);
  if (!key || !name) return null;
  return {
    id: cleanString(row.id) || newId("cat"),
    key,
    name,
    sortOrder: typeof row.sortOrder === "number" && Number.isFinite(row.sortOrder) ? row.sortOrder : 0,
  };
}

/** Normalize store payload; always merge system seed by key (idempotent upsert). */
export function normalizeTemplateStore(input: unknown): BlogArticleTemplateStore {
  const seed = blankTemplateStore();
  const row =
    input && typeof input === "object" ? (input as Record<string, unknown>) : ({} as Record<string, unknown>);

  const incomingCategories = Array.isArray(row.categories)
    ? row.categories
        .map(cleanTemplateCategory)
        .filter((c): c is BlogArticleTemplateCategory => Boolean(c))
    : [];
  const categoryByKey = new Map(seed.categories.map((c) => [c.key, { ...c }]));
  for (const cat of incomingCategories) {
    const existing = categoryByKey.get(cat.key);
    if (existing) {
      categoryByKey.set(cat.key, {
        ...existing,
        name: cat.name || existing.name,
        sortOrder: cat.sortOrder,
        id: existing.id,
      });
    } else {
      categoryByKey.set(cat.key, cat);
    }
  }

  const incomingTemplates = Array.isArray(row.templates)
    ? row.templates
        .map(cleanBlogArticleTemplate)
        .filter((t): t is BlogArticleTemplate => Boolean(t))
    : [];
  const templateByKey = new Map(seed.templates.map((t) => [t.key, { ...t, sections: t.sections.map((s) => ({ ...s })) }]));

  for (const tpl of incomingTemplates) {
    const existing = templateByKey.get(tpl.key);
    if (existing?.isSystem || BLOG_ARTICLE_SYSTEM_TEMPLATE_KEYS.has(tpl.key)) {
      // Preserve custom edits to name/description/sections for system keys,
      // but keep isSystem, stable id/key, and never archive seed templates.
      const seedSections =
        seed.templates.find((t) => t.key === tpl.key)?.sections.map((s) => ({ ...s })) ??
        existing?.sections ??
        [];
      // E01 may intentionally have zero sections; other system templates restore seed if emptied.
      const nextSections =
        tpl.key === "E01"
          ? tpl.sections
          : tpl.sections.length > 0
            ? tpl.sections
            : seedSections;
      templateByKey.set(tpl.key, {
        ...(existing ?? tpl),
        name: tpl.name || existing?.name || tpl.key,
        description: tpl.description || existing?.description || "",
        categoryKey: tpl.categoryKey || existing?.categoryKey || "general",
        icon: tpl.icon || existing?.icon || "file",
        sections: nextSections,
        archived: false,
        updatedAt: tpl.updatedAt || existing?.updatedAt || new Date().toISOString(),
        isSystem: true,
        id: existing?.id || tpl.id,
        key: tpl.key,
        createdAt: existing?.createdAt || tpl.createdAt,
      });
    } else {
      templateByKey.set(tpl.key, { ...tpl, isSystem: false });
    }
  }

  // Ensure every system template key exists
  for (const sys of seed.templates) {
    if (!templateByKey.has(sys.key)) {
      templateByKey.set(sys.key, { ...sys, sections: sys.sections.map((s) => ({ ...s })) });
    }
  }

  return {
    categories: [...categoryByKey.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    templates: [...templateByKey.values()].sort((a, b) => a.key.localeCompare(b.key)),
  };
}

/** Merge seed into existing store without clobbering custom templates or archived flags on first insert. */
export function mergeSeedIntoStore(existing: BlogArticleTemplateStore | null | undefined): BlogArticleTemplateStore {
  return normalizeTemplateStore(existing ?? blankTemplateStore());
}

function slugifyKey(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 48);
}

export function findTemplateByKey(
  store: BlogArticleTemplateStore,
  key: string
): BlogArticleTemplate | undefined {
  return store.templates.find((t) => t.key === key && !t.archived);
}

export function findTemplateById(
  store: BlogArticleTemplateStore,
  id: string
): BlogArticleTemplate | undefined {
  return store.templates.find((t) => t.id === id);
}

export function createBlogPostFromTemplate(input: {
  template: BlogArticleTemplate;
  title: string;
  collection?: string;
  sectionHeadings?: string[];
}): BlogPost {
  const post = blankBlogPost(input.title);
  const headings = input.sectionHeadings;
  const editorialSections = input.template.sections.map((def, i) =>
    blankEditorialSectionFromDef(def, headings?.[i])
  );
  // If preset supplies more headings than template sections, append extras
  if (headings && headings.length > input.template.sections.length) {
    for (let i = input.template.sections.length; i < headings.length; i++) {
      editorialSections.push(blankEditorialSection(headings[i]!));
    }
  }
  return {
    ...post,
    editorialSections,
    sourceTemplateId: input.template.id,
    sourceTemplateKey: input.template.key,
    collection: input.collection?.trim() || "",
  };
}

export function createBlogPostFromPreset(
  store: BlogArticleTemplateStore,
  preset: BlogArticleStarterPreset
): BlogPost | null {
  const template = findTemplateByKey(store, preset.templateKey);
  if (!template) return null;
  return createBlogPostFromTemplate({
    template,
    title: preset.title,
    collection: preset.collection,
    sectionHeadings: preset.sectionHeadings,
  });
}

export function duplicateTemplate(template: BlogArticleTemplate, name?: string): BlogArticleTemplate {
  const now = new Date().toISOString();
  return {
    ...template,
    id: newId("tpl"),
    key: `${template.key}_copy_${Date.now().toString(36).slice(-4)}`,
    name: name?.trim() || `${template.name} copy`,
    isSystem: false,
    archived: false,
    sections: template.sections.map((s, i) => ({
      ...s,
      id: newId("sec"),
      sortOrder: i,
      kind: s.kind === "image" ? "image" : "text",
      images: (s.images ?? []).map((img) => ({
        ...img,
        id: newId("esi"),
      })),
    })),
    createdAt: now,
    updatedAt: now,
  };
}

export function createBlankCustomTemplate(input?: {
  name?: string;
  categoryKey?: string;
}): BlogArticleTemplate {
  const now = new Date().toISOString();
  const name = input?.name?.trim() || "Custom template";
  return {
    id: newId("tpl"),
    key: `CUSTOM_${Date.now().toString(36).toUpperCase()}`,
    name,
    description: "",
    categoryKey: input?.categoryKey || "general",
    icon: "file",
    sections: [section("introduction", "Introduction", "Open the article.", 0)],
    isSystem: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}
