import sharp from "sharp";
import { pixelToUtm, pointInPolygon } from "@/lib/geo-utils";
import type { BBox } from "@/types";

/** Extract the red channel from an RGB or RGBA PNG. */
export async function extractRedChannel(
  rgbPng: Buffer
): Promise<{ data: Uint8Array; width: number; height: number }> {
  const { data, info } = await sharp(rgbPng).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const red = new Uint8Array(width * height);

  for (let i = 0; i < width * height; i++) {
    red[i] = data[i * channels]; // Red is the first channel
  }

  return { data: red, width, height };
}

/**
 * Extract the NIR channel from a CIR (Color Infrared) composite PNG.
 * In CIR composites the NIR band is mapped to the red channel.
 */
export async function extractNirChannel(
  nirPng: Buffer
): Promise<{ data: Uint8Array; width: number; height: number }> {
  return extractRedChannel(nirPng);
}

/**
 * Create a binary polygon mask in pixel space.
 * Returns a Uint8Array where 1 = inside polygon, 0 = outside.
 */
export function createPolygonMask(
  polygon: number[][],
  bbox: BBox,
  width: number,
  height: number
): Uint8Array {
  const mask = new Uint8Array(width * height);

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const [utmX, utmY] = pixelToUtm(px, py, bbox, width, height);
      if (pointInPolygon([utmX, utmY], polygon)) {
        mask[py * width + px] = 1;
      }
    }
  }

  return mask;
}

/** Map an NDVI value to an RGBA color on a red-to-green gradient. */
function ndviToColor(ndvi: number): [number, number, number] {
  if (ndvi < 0.1) return [215, 25, 28]; // red
  if (ndvi < 0.15) return [253, 174, 97]; // orange
  if (ndvi < 0.2) return [255, 255, 191]; // yellow
  if (ndvi < 0.3) return [166, 217, 106]; // light green
  if (ndvi < 0.4) return [76, 175, 80]; // green
  return [27, 94, 32]; // dark green
}

/**
 * Generate a semi-transparent NDVI heatmap PNG.
 * Masked pixels are colored by NDVI value; unmasked pixels are fully transparent.
 */
export async function generateNdviHeatmap(
  ndviValues: Float32Array,
  mask: Uint8Array,
  width: number,
  height: number
): Promise<Buffer> {
  const rgba = new Uint8Array(width * height * 4);

  for (let i = 0; i < width * height; i++) {
    if (mask[i] === 0) {
      // Fully transparent
      rgba[i * 4] = 0;
      rgba[i * 4 + 1] = 0;
      rgba[i * 4 + 2] = 0;
      rgba[i * 4 + 3] = 0;
    } else {
      const [r, g, b] = ndviToColor(ndviValues[i]);
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = b;
      rgba[i * 4 + 3] = 180;
    }
  }

  return sharp(Buffer.from(rgba), {
    raw: { width, height, channels: 4 },
  })
    .png()
    .toBuffer();
}

/** Composite the NDVI heatmap over the RGB aerial image. */
export async function createOverlayImage(
  rgbPng: Buffer,
  heatmapPng: Buffer
): Promise<Buffer> {
  return sharp(rgbPng)
    .composite([{ input: heatmapPng, blend: "over" }])
    .png()
    .toBuffer();
}
