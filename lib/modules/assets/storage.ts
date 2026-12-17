import { promises as fs } from "node:fs";
import path from "node:path";
import { isStudioOsDevAssetKey } from "./keys";
import { validationError } from "@/lib/shared/errors/app-error";

export type AssetStorageBackend = "local" | "r2";

export type PutAssetObjectInput = {
  key: string;
  body: Buffer;
  contentType: string;
};

/**
 * Day 6 default: local filesystem under `.studio-os-local-storage/`.
 * Remote R2/Spaces writes require explicit STUDIO_OS_ALLOW_R2_INGEST=1 and
 * keys must stay under studio-os/dev/ — current env R2_BUCKET is production Spaces.
 */
export function resolveAssetStorageBackend(): AssetStorageBackend {
  if (process.env.STUDIO_OS_ALLOW_R2_INGEST === "1") {
    return "r2";
  }
  return "local";
}

export function localStorageRoot() {
  return (
    process.env.STUDIO_OS_LOCAL_STORAGE_ROOT?.trim() ||
    path.join(process.cwd(), ".studio-os-local-storage")
  );
}

export async function putAssetObject(input: PutAssetObjectInput) {
  if (!isStudioOsDevAssetKey(input.key)) {
    throw validationError("Asset key must use studio-os/dev/ prefix");
  }

  const backend = resolveAssetStorageBackend();
  if (backend === "local") {
    const full = path.join(localStorageRoot(), input.key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, input.body);
    return {
      backend: "local" as const,
      key: input.key,
      url: `local://${input.key}`,
    };
  }

  // Lazy-load R2 client only when explicitly opted in (avoids AWS SDK load for local tests).
  const { putObjectBuffer } = await import("@/lib/storage-r2");
  await putObjectBuffer({
    key: input.key,
    body: input.body,
    contentType: input.contentType,
    access: "private",
    vault: "brightline",
  });
  return {
    backend: "r2" as const,
    key: input.key,
    url: `r2://${input.key}`,
  };
}

export async function assetObjectExists(key: string): Promise<boolean> {
  if (!isStudioOsDevAssetKey(key)) return false;
  const backend = resolveAssetStorageBackend();
  if (backend === "local") {
    try {
      await fs.access(path.join(localStorageRoot(), key));
      return true;
    } catch {
      return false;
    }
  }
  return true;
}

export function publicAssetUrl(key: string, storedUrl?: string | null) {
  if (storedUrl) return storedUrl;
  if (resolveAssetStorageBackend() === "local") return `local://${key}`;
  return `r2://${key}`;
}
