import { createHash } from "crypto";
import { mkdir, readFile, writeFile, access } from "fs/promises";
import { join } from "path";
import type { BBox } from "@/types";

const CACHE_DIR = join(process.cwd(), "cache", "tiles");

/** Generate a cache key from layer, bbox, and dimensions. */
function getCacheKey(
  layer: string,
  bbox: BBox,
  width: number,
  height: number
): string {
  const raw = `${layer}:${bbox.minX},${bbox.minY},${bbox.maxX},${bbox.maxY}:${width}x${height}`;
  return createHash("md5").update(raw).digest("hex");
}

/** Build the full file path for a cache entry with subdirectory bucketing. */
function getCachePath(
  layer: string,
  bbox: BBox,
  width: number,
  height: number
): string {
  const hash = getCacheKey(layer, bbox, width, height);
  const bucket = hash.slice(0, 2);
  return join(CACHE_DIR, bucket, hash);
}

/** Retrieve a cached tile. Returns null if not cached. */
export async function get(
  layer: string,
  bbox: BBox,
  width: number,
  height: number
): Promise<Buffer | null> {
  const path = getCachePath(layer, bbox, width, height);
  try {
    return await readFile(path);
  } catch {
    return null;
  }
}

/** Store a tile in the cache. Creates directories as needed. */
export async function set(
  layer: string,
  bbox: BBox,
  width: number,
  height: number,
  data: Buffer
): Promise<void> {
  const path = getCachePath(layer, bbox, width, height);
  const dir = join(path, "..");
  await mkdir(dir, { recursive: true });
  await writeFile(path, data);
}

/** Check if a tile exists in the cache. */
export async function has(
  layer: string,
  bbox: BBox,
  width: number,
  height: number
): Promise<boolean> {
  const path = getCachePath(layer, bbox, width, height);
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
