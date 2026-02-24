import proj4 from "proj4";
import type { BBox } from "@/types";

// Register EPSG:25833 (UTM zone 33N) used by Norwegian mapping services
proj4.defs(
  "EPSG:25833",
  "+proj=utm +zone=33 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs"
);

const utm33n = proj4("EPSG:4326", "EPSG:25833");

/** Convert WGS84 (lng, lat) to UTM zone 33N (easting, northing). */
export function toUtm(lng: number, lat: number): [number, number] {
  const [x, y] = utm33n.forward([lng, lat]);
  return [x, y];
}

/** Convert UTM zone 33N (easting, northing) to WGS84 (lng, lat). */
export function toWgs84(x: number, y: number): [number, number] {
  const [lng, lat] = utm33n.inverse([x, y]);
  return [lng, lat];
}

/** Expand a BBox by a given number of meters on all sides. */
export function padBbox(bbox: BBox, meters: number): BBox {
  return {
    minX: bbox.minX - meters,
    minY: bbox.minY - meters,
    maxX: bbox.maxX + meters,
    maxY: bbox.maxY + meters,
  };
}

/** Ray-casting point-in-polygon test. Point and polygon vertices are [x, y]. */
export function pointInPolygon(
  point: [number, number],
  polygon: number[][]
): boolean {
  const [px, py] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0],
      yi = polygon[i][1];
    const xj = polygon[j][0],
      yj = polygon[j][1];

    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

/** Map pixel coordinates to UTM coordinates within a bbox. */
export function pixelToUtm(
  px: number,
  py: number,
  bbox: BBox,
  width: number,
  height: number
): [number, number] {
  const x = bbox.minX + (px / width) * (bbox.maxX - bbox.minX);
  const y = bbox.maxY - (py / height) * (bbox.maxY - bbox.minY);
  return [x, y];
}

/** Map UTM coordinates to pixel coordinates within a bbox. */
export function utmToPixel(
  x: number,
  y: number,
  bbox: BBox,
  width: number,
  height: number
): [number, number] {
  const px = ((x - bbox.minX) / (bbox.maxX - bbox.minX)) * width;
  const py = ((bbox.maxY - y) / (bbox.maxY - bbox.minY)) * height;
  return [px, py];
}

/** Compute the centroid of a polygon (array of [x, y] vertices). */
export function polygonCentroid(polygon: number[][]): [number, number] {
  let cx = 0;
  let cy = 0;
  let area = 0;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0],
      yi = polygon[i][1];
    const xj = polygon[j][0],
      yj = polygon[j][1];
    const cross = xi * yj - xj * yi;
    area += cross;
    cx += (xi + xj) * cross;
    cy += (yi + yj) * cross;
  }

  area *= 0.5;

  if (Math.abs(area) < 1e-10) {
    // Degenerate polygon — fall back to simple average
    const sumX = polygon.reduce((s, p) => s + p[0], 0);
    const sumY = polygon.reduce((s, p) => s + p[1], 0);
    return [sumX / polygon.length, sumY / polygon.length];
  }

  cx /= 6 * area;
  cy /= 6 * area;
  return [cx, cy];
}

/** Compute the axis-aligned bounding box of a polygon. */
export function polygonBbox(polygon: number[][]): BBox {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;

  for (const [x, y] of polygon) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  return { minX, minY, maxX, maxY };
}
