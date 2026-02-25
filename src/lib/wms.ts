import type { BBox } from "@/types";
import { geonorgeLimiter } from "@/lib/rate-limiter";
import * as tileCache from "@/lib/tile-cache";
import sharp from "sharp";

// ---------------------------------------------------------------------------
// Kartverket open WMTS endpoint – Norgeibilder (ortofoto)
// ---------------------------------------------------------------------------

const WMTS_BASE =
  "https://opencache.statkart.no/gatekeeper/gk/gk.open_nib_utm33_wmts_v2";
const WMTS_LAYER = "Nibcache_UTM33_EUREF89_v2";
const TILE_MATRIX_SET = "default028mm";
const TILE_FORMAT = "image/jpgpng";

// CRS: EPSG:25833 (UTM33N)
const TILE_SIZE = 256; // pixels
const ORIGIN_X = -2500000; // top-left X in EPSG:25833
const ORIGIN_Y = 9045984; // top-left Y in EPSG:25833
const SCALE_DENOM_0 = 7.737142857141884e7;
const PIXEL_SIZE = 0.00028; // 0.28 mm in metres

/** Number of zoom levels available (0–19 should cover most needs). */
const MAX_ZOOM = 19;

// ---------------------------------------------------------------------------
// Tile-grid helpers
// ---------------------------------------------------------------------------

/** Metres per pixel at a given zoom level. */
function resolution(zoom: number): number {
  return (SCALE_DENOM_0 / Math.pow(2, zoom)) * PIXEL_SIZE;
}

/** Width/height of one tile in CRS units (metres) at a given zoom level. */
function tileSpan(zoom: number): number {
  return resolution(zoom) * TILE_SIZE;
}

/**
 * Pick the best zoom level so that the pixel resolution is close to the
 * desired metres-per-pixel. Clamps to [0, MAX_ZOOM].
 */
function pickZoom(desiredMetresPerPx: number): number {
  let best = 0;
  let bestDiff = Infinity;
  for (let z = 0; z <= MAX_ZOOM; z++) {
    const diff = Math.abs(resolution(z) - desiredMetresPerPx);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = z;
    }
  }
  return best;
}

/** Convert a CRS coordinate to tile col/row indices at a given zoom level. */
function crsToTile(
  x: number,
  y: number,
  zoom: number
): { col: number; row: number } {
  const span = tileSpan(zoom);
  const col = Math.floor((x - ORIGIN_X) / span);
  // Y-axis is inverted: origin is top-left, rows increase downward
  const row = Math.floor((ORIGIN_Y - y) / span);
  return { col, row };
}

/** Return the CRS coordinate of the top-left corner of a tile. */
function tileToCrs(
  col: number,
  row: number,
  zoom: number
): { x: number; y: number } {
  const span = tileSpan(zoom);
  return {
    x: ORIGIN_X + col * span,
    y: ORIGIN_Y - row * span,
  };
}

// ---------------------------------------------------------------------------
// WMTS tile fetching (single tile, with cache + rate limiter)
// ---------------------------------------------------------------------------

/** Build a KVP WMTS GetTile URL. */
function buildWmtsTileUrl(zoom: number, row: number, col: number): string {
  const params = new URLSearchParams({
    SERVICE: "WMTS",
    VERSION: "1.0.0",
    REQUEST: "GetTile",
    LAYER: WMTS_LAYER,
    STYLE: "default",
    FORMAT: TILE_FORMAT,
    TILEMATRIXSET: TILE_MATRIX_SET,
    TILEMATRIX: String(zoom),
    TILEROW: String(row),
    TILECOL: String(col),
  });
  return `${WMTS_BASE}?${params.toString()}`;
}

/**
 * Fetch a single WMTS tile image. Uses the tile cache (keyed by
 * layer/zoom/row/col) and the shared rate limiter.
 */
async function fetchSingleTile(
  zoom: number,
  row: number,
  col: number
): Promise<Buffer> {
  // Reuse the existing tile-cache by encoding tile coordinates into a
  // synthetic BBox key. This avoids changing the cache module's interface.
  const cacheLayer = `wmts_${WMTS_LAYER}`;
  const cacheBbox: BBox = {
    minX: zoom,
    minY: row,
    maxX: col,
    maxY: 0,
  };

  const cached = await tileCache.get(cacheLayer, cacheBbox, TILE_SIZE, TILE_SIZE);
  if (cached) {
    return cached;
  }

  const url = buildWmtsTileUrl(zoom, row, col);

  await geonorgeLimiter.acquire();

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `WMTS tile request failed (z=${zoom}, row=${row}, col=${col}): ` +
        `HTTP ${response.status} ${response.statusText}`
    );
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  // Basic sanity check: the response should look like an image
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("xml") || contentType.includes("text")) {
    const errText = buffer.toString("utf-8").slice(0, 500);
    throw new Error(`WMTS returned an error (z=${zoom}, row=${row}, col=${col}): ${errText}`);
  }

  await tileCache.set(cacheLayer, cacheBbox, TILE_SIZE, TILE_SIZE, buffer);

  return buffer;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Fetch an ortofoto RGB image covering the given UTM33 bounding box.
 *
 * The function determines which WMTS tiles intersect the bbox, fetches them
 * (using cache and rate limiting), stitches them into a single image with
 * Sharp, crops to the exact bbox, and resizes to the requested output
 * dimensions.
 *
 * @param bbox   Bounding box in EPSG:25833 (UTM33N) coordinates.
 * @param width  Desired output width in pixels.
 * @param height Desired output height in pixels.
 * @returns      A PNG buffer of size width x height.
 */
export async function fetchRgbTile(
  bbox: BBox,
  width: number,
  height: number
): Promise<Buffer> {
  const bboxWidth = bbox.maxX - bbox.minX;
  const bboxHeight = bbox.maxY - bbox.minY;

  // Pick zoom level based on desired ground resolution
  const desiredRes = bboxWidth / width;
  const zoom = pickZoom(desiredRes);
  const res = resolution(zoom);
  const span = tileSpan(zoom);

  // Determine the range of tiles that cover the bbox
  const topLeft = crsToTile(bbox.minX, bbox.maxY, zoom);
  const bottomRight = crsToTile(bbox.maxX, bbox.minY, zoom);

  const minCol = topLeft.col;
  const maxCol = bottomRight.col;
  const minRow = topLeft.row;
  const maxRow = bottomRight.row;

  const numCols = maxCol - minCol + 1;
  const numRows = maxRow - minRow + 1;

  // Fetch all tiles in parallel
  const tilePromises: Promise<{ col: number; row: number; data: Buffer }>[] = [];

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      tilePromises.push(
        fetchSingleTile(zoom, r, c).then((data) => ({ col: c, row: r, data }))
      );
    }
  }

  const tiles = await Promise.all(tilePromises);

  // Stitch tiles into one large image
  const stitchedWidth = numCols * TILE_SIZE;
  const stitchedHeight = numRows * TILE_SIZE;

  const compositeInputs = tiles.map((t) => ({
    input: t.data,
    left: (t.col - minCol) * TILE_SIZE,
    top: (t.row - minRow) * TILE_SIZE,
  }));

  // Create a blank canvas and composite all tiles onto it
  const stitched = sharp({
    create: {
      width: stitchedWidth,
      height: stitchedHeight,
      channels: 3,
      background: { r: 0, g: 0, b: 0 },
    },
  })
    .composite(compositeInputs)
    .png();

  // Calculate the pixel offsets of the bbox within the stitched image.
  // Top-left corner of the top-left tile in CRS coordinates:
  const gridOrigin = tileToCrs(minCol, minRow, zoom);

  // Pixel offsets (the CRS Y-axis points up, pixel Y-axis points down)
  const cropLeft = Math.round((bbox.minX - gridOrigin.x) / res);
  const cropTop = Math.round((gridOrigin.y - bbox.maxY) / res);
  const cropWidth = Math.round(bboxWidth / res);
  const cropHeight = Math.round(bboxHeight / res);

  // Clamp to stitched image bounds (safety)
  const safeLeft = Math.max(0, Math.min(cropLeft, stitchedWidth - 1));
  const safeTop = Math.max(0, Math.min(cropTop, stitchedHeight - 1));
  const safeWidth = Math.min(cropWidth, stitchedWidth - safeLeft);
  const safeHeight = Math.min(cropHeight, stitchedHeight - safeTop);

  // Extract the bbox region from the stitched image, resize to requested
  // output dimensions, and encode as PNG.
  const result = await stitched
    .toBuffer()
    .then((buf) =>
      sharp(buf)
        .extract({
          left: safeLeft,
          top: safeTop,
          width: Math.max(1, safeWidth),
          height: Math.max(1, safeHeight),
        })
        .resize(width, height)
        .png()
        .toBuffer()
    );

  return result;
}
