import type { BBox } from "@/types";
import { geonorgeLimiter } from "@/lib/rate-limiter";
import * as tileCache from "@/lib/tile-cache";

const WMS_BASE = "https://wms.geonorge.no/skwms1/wms.nib";

/** Build a WMS GetMap URL for the given layer and parameters. */
function buildGetMapUrl(
  layer: string,
  bbox: BBox,
  width: number,
  height: number
): string {
  const params = new URLSearchParams({
    SERVICE: "WMS",
    VERSION: "1.3.0",
    REQUEST: "GetMap",
    LAYERS: layer,
    CRS: "EPSG:25833",
    BBOX: `${bbox.minX},${bbox.minY},${bbox.maxX},${bbox.maxY}`,
    WIDTH: String(width),
    HEIGHT: String(height),
    FORMAT: "image/png",
  });

  return `${WMS_BASE}?${params.toString()}`;
}

/** Check if a response body looks like a WMS XML error. */
function isXmlError(contentType: string, body: Buffer): boolean {
  if (contentType.includes("xml") || contentType.includes("text")) {
    return true;
  }

  const head = body.subarray(0, 100).toString("utf-8");
  return head.startsWith("<?xml") || head.includes("<ServiceException");
}

/** Fetch a single WMS tile, using cache and rate limiting. */
export async function fetchWmsTile(
  layer: string,
  bbox: BBox,
  width: number,
  height: number
): Promise<Buffer> {
  // Check cache first
  const cached = await tileCache.get(layer, bbox, width, height);
  if (cached) {
    return cached;
  }

  const url = buildGetMapUrl(layer, bbox, width, height);

  await geonorgeLimiter.acquire();

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `WMS request failed for layer "${layer}": HTTP ${response.status} ${response.statusText}`
    );
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") ?? "";

  if (isXmlError(contentType, buffer)) {
    const errorText = buffer.toString("utf-8").slice(0, 500);
    throw new Error(
      `WMS returned an error for layer "${layer}": ${errorText}`
    );
  }

  // Store in cache
  await tileCache.set(layer, bbox, width, height, buffer);

  return buffer;
}

/** Fetch both RGB (Ortofoto) and NIR (Infrarødt CIR) tiles in parallel. */
export async function fetchRgbAndNir(
  bbox: BBox,
  tileSize: number
): Promise<{ rgb: Buffer; nir: Buffer }> {
  const [rgb, nir] = await Promise.all([
    fetchWmsTile("Ortofoto", bbox, tileSize, tileSize),
    fetchWmsTile("Infrarødt", bbox, tileSize, tileSize),
  ]);

  return { rgb, nir };
}
