import type { BBox, BuildingFeature } from "@/types";
import { geonorgeLimiter } from "@/lib/rate-limiter";
import { polygonBbox } from "@/lib/geo-utils";

const WFS_ENDPOINT =
  "https://wfs.geonorge.no/skwms1/wfs.inspire-bu-core2d";
const FEATURE_TYPE = "bu-core2d:Building";
const PAGE_SIZE = 1000;

/** Fetch all buildings within a UTM bounding box from the INSPIRE WFS service. */
export async function fetchBuildings(bbox: BBox): Promise<BuildingFeature[]> {
  const allFeatures: BuildingFeature[] = [];
  let startIndex = 0;

  while (true) {
    await geonorgeLimiter.acquire();

    const params = new URLSearchParams({
      SERVICE: "WFS",
      VERSION: "2.0.0",
      REQUEST: "GetFeature",
      TYPENAMES: FEATURE_TYPE,
      SRSNAME: "EPSG:25833",
      BBOX: `${bbox.minX},${bbox.minY},${bbox.maxX},${bbox.maxY},EPSG:25833`,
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

  // Match individual building members — handles both <wfs:member> and <member> wrappers
  const memberPattern =
    /<(?:wfs:)?member\b[^>]*>([\s\S]*?)<\/(?:wfs:)?member>/g;
  let memberMatch: RegExpExecArray | null;

  while ((memberMatch = memberPattern.exec(gml)) !== null) {
    const memberXml = memberMatch[1];

    // Check this member contains a Building element
    if (
      !/<(?:bu-core2d:)?Building\b/i.test(memberXml)
    ) {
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
  // Extract polygon coordinates from gml:posList
  const polygon = extractPolygon(xml);
  if (!polygon || polygon.length < 3) {
    return null;
  }

  // Extract inspireId / localId
  const inspireId = extractInspireId(xml);
  if (!inspireId) {
    return null;
  }

  // Extract optional fields
  const currentUse = extractTagContent(xml, "currentUse") ??
    extractTagContent(xml, "bu-base:currentUse") ??
    extractHrefAttribute(xml, "currentUse") ??
    undefined;

  const floorsStr = extractTagContent(xml, "numberOfFloorsAboveGround") ??
    extractTagContent(xml, "bu-base:numberOfFloorsAboveGround");
  const floors = floorsStr ? parseInt(floorsStr, 10) : undefined;

  const externalRef = extractTagContent(xml, "reference") ??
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
  // Look for gml:posList in the exterior ring
  const exteriorPattern =
    /<gml:exterior>[\s\S]*?<gml:posList\b([^>]*)>([\s\S]*?)<\/gml:posList>/;
  const match = exteriorPattern.exec(xml);

  if (!match) {
    // Fallback: try any posList
    const fallback = /<gml:posList\b([^>]*)>([\s\S]*?)<\/gml:posList>/.exec(xml);
    if (!fallback) return null;
    return parsePosList(fallback[1], fallback[2]);
  }

  return parsePosList(match[1], match[2]);
}

function parsePosList(attributes: string, content: string): number[][] | null {
  // Determine stride from srsDimension attribute
  const dimMatch = /srsDimension\s*=\s*"(\d+)"/.exec(attributes);
  const stride = dimMatch ? parseInt(dimMatch[1], 10) : 2;

  const values = content.trim().split(/\s+/).map(Number);
  if (values.length < stride * 3) return null; // need at least 3 vertices

  const coords: number[][] = [];
  for (let i = 0; i + stride - 1 < values.length; i += stride) {
    // Only take x, y (skip z if present)
    coords.push([values[i], values[i + 1]]);
  }

  return coords;
}

function extractInspireId(xml: string): string | null {
  // Try localId within InspireId / Identifier
  const localIdPattern =
    /<(?:base:)?localId>([\s\S]*?)<\/(?:base:)?localId>/;
  const match = localIdPattern.exec(xml);
  if (match) return match[1].trim();

  // Fallback: gml:id attribute on the Building element
  const gmlIdPattern = /<(?:bu-core2d:)?Building[^>]+gml:id="([^"]+)"/;
  const idMatch = gmlIdPattern.exec(xml);
  if (idMatch) return idMatch[1].trim();

  return null;
}

function extractTagContent(
  xml: string,
  tagName: string
): string | null {
  // Match tag with optional namespace prefix, get text content
  const pattern = new RegExp(
    `<(?:[\\w-]+:)?${escapeRegex(tagName)}[^>]*>([^<]+)<\\/`
  );
  const match = pattern.exec(xml);
  return match ? match[1].trim() : null;
}

function extractHrefAttribute(
  xml: string,
  tagName: string
): string | null {
  const pattern = new RegExp(
    `<(?:[\\w-]+:)?${escapeRegex(tagName)}[^>]+xlink:href="([^"]+)"`
  );
  const match = pattern.exec(xml);
  if (!match) return null;
  // Extract the fragment or last path segment as the value
  const href = match[1];
  const fragment = href.split(/[#/]/).pop();
  return fragment || href;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
