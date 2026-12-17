/**
 * Scan MediaAsset rows for missing objects (DB → live public media endpoint).
 * Avoids local R2 HeadObject (prod API tokens may 401 from CLI).
 *
 * Usage:
 *   BRIGHTLINE_ENV=production npx tsx scripts/scan-broken-media-assets.ts
 *   BRIGHTLINE_ENV=production APPLY_DELETE_UNUSED=1 npx tsx scripts/scan-broken-media-assets.ts
 *
 * APPLY_DELETE_UNUSED only deletes MediaAsset rows that are:
 *   - missing in storage (preview key + siblings fail)
 *   - not hero / ProjectMedia / delivery / design cover
 */
import "./load-cli-env";
import fs from "node:fs";
import path from "node:path";

const MEDIA_BASE = "https://brightlinephotography.com/api/media/public";

type Cache = Map<string, boolean>;

async function objectExists(key: string, cache: Cache, attempts = 3): Promise<boolean> {
  const clean = key.replace(/^\/+/, "").trim();
  if (!clean) return false;
  if (cache.has(clean)) return cache.get(clean)!;

  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(`${MEDIA_BASE}?key=${encodeURIComponent(clean)}`, {
        redirect: "manual",
      });
      if (res.status === 302) {
        const signedUrl = res.headers.get("location");
        if (signedUrl) {
          const upstream = await fetch(signedUrl, { headers: { Range: "bytes=0-0" } });
          if (upstream.ok || upstream.status === 206) {
            cache.set(clean, true);
            return true;
          }
          if (upstream.status === 404 || upstream.status === 403) {
            cache.set(clean, false);
            return false;
          }
        }
      }
      if (res.status === 404) {
        cache.set(clean, false);
        return false;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  cache.set(clean, false);
  return false;
}

function siblingFull(key: string): string | null {
  if (!key.includes("/web_thumb/")) return null;
  const full = key.replace(/\/web_thumb\//g, "/web_full/");
  return full !== key ? full : null;
}

function siblingThumb(key: string): string | null {
  if (!key.includes("/web_full/")) return null;
  const thumb = key.replace(/\/web_full\//g, "/web_thumb/");
  return thumb !== key ? thumb : null;
}

async function keyUsable(
  key: string | null | undefined,
  cache: Cache,
  extractPublicMediaKey: (v: string) => string | null
): Promise<{ ok: boolean; normalized: string | null }> {
  if (!key?.trim()) return { ok: false, normalized: null };
  let normalized = extractPublicMediaKey(key) ?? key.replace(/^\/+/, "").trim();
  if (/^https?:\/\//i.test(normalized)) {
    try {
      normalized = new URL(normalized).pathname.replace(/^\/+/, "");
    } catch {
      return { ok: false, normalized: null };
    }
  }
  if (!normalized) return { ok: false, normalized: null };

  if (await objectExists(normalized, cache)) return { ok: true, normalized };
  const sibF = siblingFull(normalized);
  if (sibF && (await objectExists(sibF, cache))) return { ok: true, normalized };
  const sibT = siblingThumb(normalized);
  if (sibT && (await objectExists(sibT, cache))) return { ok: true, normalized };
  return { ok: false, normalized };
}

async function main() {
  const { prisma } = await import("@/lib/prisma");
  const { extractPublicMediaKey } = await import("@/lib/r2");

  const applyDelete = process.env.APPLY_DELETE_UNUSED === "1";
  const concurrency = Math.max(1, Number(process.env.CONCURRENCY || 6));
  const cache: Cache = new Map();

  const assets = await prisma.mediaAsset.findMany({
    select: {
      id: true,
      alt: true,
      kind: true,
      keyFull: true,
      keyThumb: true,
      posterKey: true,
      providerId: true,
      projectMedia: {
        select: {
          project: { select: { title: true, slug: true, section: true } },
        },
      },
      deliveryPackageItems: { select: { id: true }, take: 1 },
      heroFor: { select: { id: true }, take: 1 },
      studioHeroFor: { select: { id: true }, take: 1 },
      designCoverFor: { select: { id: true }, take: 1 },
    },
  });

  console.log(`Scanning ${assets.length} MediaAsset rows (concurrency=${concurrency})…`);

  type Row = {
    id: string;
    alt: string | null;
    kind: string;
    keyFull: string | null;
    keyThumb: string | null;
    posterKey: string | null;
    projects: string[];
    isHero: boolean;
    inGallery: boolean;
    inDelivery: boolean;
    unused: boolean;
  };

  const broken: Row[] = [];
  let checked = 0;
  const queue = [...assets];

  async function checkOne(asset: (typeof assets)[number]): Promise<Row | null> {
    if (asset.providerId) return null;

    const thumb = await keyUsable(asset.keyThumb, cache, extractPublicMediaKey);
    const full = await keyUsable(asset.keyFull, cache, extractPublicMediaKey);
    const poster = await keyUsable(asset.posterKey, cache, extractPublicMediaKey);
    const previewOk = thumb.ok || full.ok || poster.ok;
    if (previewOk) return null;

    const projects = asset.projectMedia.map(
      (pm) => `${pm.project.section}/${pm.project.slug} (${pm.project.title})`
    );
    const isHero =
      asset.heroFor.length > 0 || asset.studioHeroFor.length > 0 || asset.designCoverFor.length > 0;
    const inGallery = asset.projectMedia.length > 0;
    const inDelivery = asset.deliveryPackageItems.length > 0;
    const unused = !isHero && !inGallery && !inDelivery;

    return {
      id: asset.id,
      alt: asset.alt,
      kind: asset.kind,
      keyFull: full.normalized,
      keyThumb: thumb.normalized,
      posterKey: poster.normalized,
      projects,
      isHero,
      inGallery,
      inDelivery,
      unused,
    };
  }

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (queue.length) {
        const asset = queue.shift();
        if (!asset) break;
        const row = await checkOne(asset);
        checked += 1;
        if (checked % 25 === 0 || checked === assets.length) {
          process.stdout.write(`\rChecked ${checked}/${assets.length} (broken: ${broken.length})`);
        }
        if (row) broken.push(row);
      }
    })
  );
  console.log("\n");

  const unusedBroken = broken.filter((b) => b.unused);
  const linkedBroken = broken.filter((b) => !b.unused);

  const outDir = path.join(process.cwd(), "tmp");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `broken-media-${Date.now()}.json`);
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        scannedAt: new Date().toISOString(),
        totalAssets: assets.length,
        brokenCount: broken.length,
        unusedBrokenCount: unusedBroken.length,
        linkedBrokenCount: linkedBroken.length,
        broken,
      },
      null,
      2
    )
  );

  console.log(`OK assets: ${assets.length - broken.length - assets.filter((a) => a.providerId).length}`);
  console.log(`Broken (no usable object): ${broken.length}`);
  console.log(`  unused (safe delete candidates): ${unusedBroken.length}`);
  console.log(`  linked to projects/hero/delivery: ${linkedBroken.length}`);
  console.log(`Report: ${outPath}`);

  if (linkedBroken.length) {
    console.log("\nLinked broken (first 20):");
    for (const b of linkedBroken.slice(0, 20)) {
      console.log(
        `  ${b.id} hero=${b.isHero} gallery=${b.inGallery} | ${b.projects.join("; ") || "(none)"}`
      );
      console.log(`    thumb=${b.keyThumb || "-"}`);
      console.log(`    full=${b.keyFull || "-"}`);
      console.log(`    alt=${(b.alt || "").slice(0, 90)}`);
    }
  }

  if (unusedBroken.length) {
    console.log(`\nUnused broken sample (first 10 of ${unusedBroken.length}):`);
    for (const b of unusedBroken.slice(0, 10)) {
      console.log(`  ${b.id} full=${b.keyFull || "-"} alt=${(b.alt || "").slice(0, 60)}`);
    }
  }

  if (applyDelete) {
    if (!unusedBroken.length) {
      console.log("No unused broken assets to delete.");
    } else {
      console.log(`Deleting ${unusedBroken.length} unused broken MediaAsset rows…`);
      let deleted = 0;
      for (const b of unusedBroken) {
        await prisma.mediaAsset.delete({ where: { id: b.id } });
        deleted += 1;
      }
      console.log(`Deleted ${deleted}.`);
    }
  } else {
    console.log("\nDry run. Delete unused broken with:");
    console.log(
      "  BRIGHTLINE_ENV=production APPLY_DELETE_UNUSED=1 npx tsx scripts/scan-broken-media-assets.ts"
    );
  }

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
