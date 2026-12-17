import { promises as fs } from "node:fs";
import path from "node:path";
import { localStorageRoot } from "@/lib/modules/assets/storage";
import { isStudioOsDevAssetKey } from "@/lib/modules/assets/keys";
import { validationError, notFoundError } from "@/lib/shared/errors/app-error";

/** Resolve a studio-os/dev key to an absolute path under the local storage root. */
export async function resolveLocalAssetPath(key: string) {
  if (!isStudioOsDevAssetKey(key)) {
    throw validationError("Invalid storage key");
  }
  const root = path.resolve(localStorageRoot());
  const full = path.resolve(path.join(root, key));
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw validationError("Path escapes storage root");
  }
  try {
    await fs.access(full);
  } catch {
    throw notFoundError("Asset object not found");
  }
  return full;
}

export async function readLocalAssetBuffer(key: string) {
  const full = await resolveLocalAssetPath(key);
  return fs.readFile(full);
}
