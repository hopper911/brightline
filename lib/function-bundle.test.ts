import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

const root = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

function routeFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(rel);
    return /^route\.tsx?$/.test(entry.name) ? [rel] : [];
  });
}

describe("function bundle footprint", () => {
  it("signs gallery assets without importing sharp", () => {
    expect(read("lib/admin-gallery-detail.ts")).toContain("@/lib/gallery-asset-sign");
    expect(read("lib/gallery-asset-sign.ts")).not.toMatch(/from "sharp"/);
  });

  it("does not split a function group with the default 300 second duration", () => {
    const redundant = routeFiles("app").filter((file) =>
      /export const maxDuration\s*=\s*300\b/.test(read(file)),
    );
    expect(redundant).toEqual([]);
  });

  it("keeps development accounting storage out of deployments", () => {
    expect(nextConfig.outputFileTracingExcludes?.["*"]).toContain("./.business-accounting-storage/**/*");
    expect(read(".vercelignore").split("\n")).toContain(".business-accounting-storage/");
    expect(read(".vercelignore").split("\n")).toContain("app/admin/(dashboard)/projects/*/contracts");
  });

  it("keeps googleapis out of production dependencies", () => {
    const pkg = JSON.parse(read("package.json")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.dependencies.googleapis).toBeUndefined();
    expect(pkg.devDependencies.googleapis).toBeDefined();
  });
});
