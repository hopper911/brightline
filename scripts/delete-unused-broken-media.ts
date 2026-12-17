/**
 * Delete MediaAsset rows from the latest confirmed broken-media report
 * that are still unused (no project / hero / delivery links).
 *
 *   BRIGHTLINE_ENV=production npx tsx scripts/delete-unused-broken-media.ts
 */
import "./load-cli-env";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";

async function main() {
  const conf = fs
    .readdirSync("tmp")
    .filter((f) => f.startsWith("broken-media-confirmed"))
    .map((f) => path.join("tmp", f))
    .sort()
    .at(-1);
  if (!conf) throw new Error("No confirmed broken-media report in tmp/");

  const data = JSON.parse(fs.readFileSync(conf, "utf8")) as {
    unused: Array<{ id: string }>;
  };
  const ids = data.unused.map((u) => u.id);
  console.log(`Deleting up to ${ids.length} unused broken assets from ${conf}`);

  let deleted = 0;
  let skipped = 0;
  for (const id of ids) {
    const a = await prisma.mediaAsset.findUnique({
      where: { id },
      select: {
        id: true,
        projectMedia: { select: { projectId: true }, take: 1 },
        heroFor: { select: { id: true }, take: 1 },
        deliveryPackageItems: { select: { id: true }, take: 1 },
        studioHeroFor: { select: { id: true }, take: 1 },
        designCoverFor: { select: { id: true }, take: 1 },
      },
    });
    if (!a) {
      skipped += 1;
      continue;
    }
    const linked =
      a.projectMedia.length ||
      a.heroFor.length ||
      a.deliveryPackageItems.length ||
      a.studioHeroFor.length ||
      a.designCoverFor.length;
    if (linked) {
      console.log("SKIP linked", id);
      skipped += 1;
      continue;
    }
    await prisma.mediaAsset.delete({ where: { id } });
    deleted += 1;
  }

  console.log({
    deleted,
    skipped,
    remainingMediaAssets: await prisma.mediaAsset.count(),
  });
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
