import type { BBox, BuildingFeature } from "@/types";
import { geonorgeLimiter } from "@/lib/rate-limiter";
import { polygonBbox, toUtm, toWgs84 } from "@/lib/geo-utils";

const WFS_ENDPOINT =
  "https://wfs.geonorge.no/skwms1/wfs.inspire-bu-core2d";
const FEATURE_TYPE = "bu-core2d:Building";
const PAGE_SIZE = 1000;

/**
 * Fetch all buildings within a UTM bounding box from the INSPIRE WFS service.
 * The WFS serves data in EPSG:4258 (ETRS89, ~WGS84), so we convert our UTM
 * bbox to lat/lng for the query, then convert response polygons back to UTM.
 */
export async function fetchBuildings(bbox: BBox): Promise<BuildingFeature[]> {
  // Convert UTM bbox corners to WGS84 for the WFS query
  const [minLng, minLat] = toWgs84(bbox.minX, bbox.minY);
  const [maxLng, maxLat] = toWgs84(bbox.maxX, bbox.maxY);

  const allFeatures: BuildingFeature[] = [];
  let startIndex = 0;

  while (true) {
    await geonorgeLimiter.acquire();

    // WFS 2.0 with EPSG:4258 expects lat,lng,lat,lng order in BBOX
    const params = new URLSearchParams({
      SERVICE: "WFS",
      VERSION: "2.0.0",
      REQUEST: "GetFeature",
      TYPENAMES: FEATURE_TYPE,
      BBOX: `${minLat},${minLng},${maxLat},${maxLng}`,
      COUNT: String(PAGE_SIZE),
      startIndex: String(startIndex),
    });

    const url = `${WFS_ENDPOINT}?${params.toString()}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `WFS request failed: ${response.status} ${response.statusText}`
      );
    }

    const gml = await response.text();
    const features = parseGmlBuildings(gml);
    allFeatures.push(...features);

    if (features.length < PAGE_SIZE) {
      break;
    }

    startIndex += PAGE_SIZE;
  }

  return allFeatures;
}

/** Parse INSPIRE GML response into BuildingFeature objects. */
export function parseGmlBuildings(gml: string): BuildingFeature[] {
  const features: BuildingFeature[] = [];

  // Match individual building members
  const memberPattern =
    /<(?:wfs:)?member\b[^>]*>([\s\S]*?)<\/(?:wfs:)?member>/g;
  let memberMatch: RegExpExecArray | null;

  while ((memberMatch = memberPattern.exec(gml)) !== null) {
    const memberXml = memberMatch[1];

    if (!/<(?:bu-core2d:)?Building\b/i.test(memberXml)) {
      continue;
    }

    const feature = parseSingleBuilding(memberXml);
    if (feature) {
      features.push(feature);
    }
  }

  return features;
}

function parseSingleBuilding(xml: string): BuildingFeature | null {
  // Extract polygon coordinates — skip buildings that only have Point geometry
  const polygon = extractPolygon(xml);
  if (!polygon || polygon.length < 3) {
    return null;
  }

  const inspireId = extractInspireId(xml);
  if (!inspireId) {
    return null;
  }

  // Extract optional fields
  const currentUse =
    extractHrefAttribute(xml, "currentUse") ??
    extractTagContent(xml, "currentUse") ??
    undefined;

  const floorsStr =
    extractTagContent(xml, "numberOfFloorsAboveGround") ??
    extractTagContent(xml, "bu-base:numberOfFloorsAboveGround");
  const floors = floorsStr ? parseInt(floorsStr, 10) : undefined;

  const externalRef =
    extractTagContent(xml, "reference") ??
    extractTagContent(xml, "bu-base:reference") ??
    undefined;

  const bbox = polygonBbox(polygon);

  return {
    id: inspireId,
    inspireId,
    polygon,
    currentUse,
    floors: floors && !isNaN(floors) ? floors : undefined,
    externalRef,
    bbox,
  };
}

function extractPolygon(xml: string): number[][] | null {
  // Only extract Polygon geometry, skip Point-only buildings
  const exteriorPattern =
    /<gml:exterior>[\s\S]*?<gml:posList\b([^>]*)>([\s\S]*?)<\/gml:posList>/;
  const match = exteriorPattern.exec(xml);

  if (!match) {
    // Fallback: try any posList (but not gml:pos which is a point)
    const fallback =
      /<gml:posList\b([^>]*)>([\s\S]*?)<\/gml:posList>/.exec(xml);
    if (!fallback) return null;
    return parsePosList(fallback[1], fallback[2]);
  }

  return parsePosList(match[1], match[2]);
}

/**
 * Parse a GML posList string into UTM coordinate pairs.
 * The WFS returns coordinates in EPSG:4258 as (lat, lng) pairs.
 * We convert each vertex to UTM (EPSG:25833) for our pipeline.
 */
function parsePosList(
  attributes: string,
  content: string
): number[][] | null {
  const dimMatch = /srsDimension\s*=\s*"(\d+)"/.exec(attributes);
  const stride = dimMatch ? parseInt(dimMatch[1], 10) : 2;

  const values = content.trim().split(/\s+/).map(Number);
  if (values.length < stride * 3) return null;

  const coords: number[][] = [];
  for (let i = 0; i + stride - 1 < values.length; i += stride) {
    // GML in EPSG:4258: values are (lat, lng) — convert to UTM [easting, northing]
    const lat = values[i];
    const lng = values[i + 1];
    const [utmX, utmY] = toUtm(lng, lat);
    coords.push([utmX, utmY]);
  }

  return coords;
}

function extractInspireId(xml: string): string | null {
  const localIdPattern =
    /<(?:base:)?localId>([\s\S]*?)<\/(?:base:)?localId>/;
  const match = localIdPattern.exec(xml);
  if (match) return match[1].trim();

  const gmlIdPattern = /<(?:bu-core2d:)?Building[^>]+gml:id="([^"]+)"/;
  const idMatch = gmlIdPattern.exec(xml);
  if (idMatch) return idMatch[1].trim();

  return null;
}

function extractTagContent(xml: string, tagName: string): string | null {
  const pattern = new RegExp(
    `<(?:[\\w-]+:)?${escapeRegex(tagName)}[^>]*>([^<]+)<\\/`
  );
  const match = pattern.exec(xml);
  return match ? match[1].trim() : null;
}

function extractHrefAttribute(xml: string, tagName: string): string | null {
  const pattern = new RegExp(
    `<(?:[\\w-]+:)?${escapeRegex(tagName)}[^>]+xlink:href="([^"]+)"`
  );
  const match = pattern.exec(xml);
  if (!match) return null;
  const href = match[1];
  const fragment = href.split(/[#/]/).pop();
  return fragment || href;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
