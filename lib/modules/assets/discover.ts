import { promises as fs } from "node:fs";
import path from "node:path";
import {
  assertNotSymlinkOutsideRoot,
  assertSafeSourcePath,
  extensionAllowed,
} from "./validate";

export type DiscoveredFile = {
  absolutePath: string;
  relativePath: string;
  size: number;
};

/**
 * Non-recursive by default for Lightroom export folders.
 * Set recursive=true only for controlled nested export trees.
 */
export async function discoverImageFiles(
  sourceDir: string,
  opts?: { recursive?: boolean }
): Promise<DiscoveredFile[]> {
  const root = assertSafeSourcePath(sourceDir, sourceDir);
  const out: DiscoveredFile[] = [];

  async function walk(dir: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        // Resolve and ensure still inside root; skip link dirs unless recursive
        try {
          await assertNotSymlinkOutsideRoot(root, abs);
        } catch {
          continue;
        }
      }
      if (entry.isDirectory()) {
        if (opts?.recursive) await walk(abs);
        continue;
      }
      if (!entry.isFile() && !entry.isSymbolicLink()) continue;
      if (!extensionAllowed(abs)) continue;
      if (entry.name.startsWith(".")) continue;
      const st = await fs.stat(abs);
      if (!st.isFile()) continue;
      out.push({
        absolutePath: abs,
        relativePath: path.relative(root, abs),
        size: st.size,
      });
    }
  }

  await walk(root);
  out.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return out;
}
