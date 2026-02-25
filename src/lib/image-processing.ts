import sharp from "sharp";
import { pixelToUtm, pointInPolygon } from "@/lib/geo-utils";
import type { BBox } from "@/types";

/** Extract raw RGB data from a PNG buffer (3 bytes per pixel, row-major). */
export async function extractRgbChannels(
  pngBuffer: Buffer
): Promise<{ data: Uint8Array; width: number; height: number }> {
  const { data, info } = await sharp(pngBuffer)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;

  return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width, height };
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

/** Map an ExG value to an RGB color on a red-to-green gradient. */
function exgToColor(exg: number): [number, number, number] {
  if (exg < 0.1) return [215, 25, 28]; // red
  if (exg < 0.15) return [253, 174, 97]; // orange
  if (exg < 0.2) return [255, 255, 191]; // yellow
  if (exg < 0.3) return [166, 217, 106]; // light green
  if (exg < 0.4) return [76, 175, 80]; // green
  return [27, 94, 32]; // dark green
}

/**
 * Generate a semi-transparent vegetation heatmap PNG.
 * Masked pixels are colored by ExG value; unmasked pixels are fully transparent.
 */
export async function generateVegetationHeatmap(
  exgValues: Float32Array,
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
      const [r, g, b] = exgToColor(exgValues[i]);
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

/** Composite the vegetation heatmap over the RGB aerial image. */
export async function createOverlayImage(
  rgbPng: Buffer,
  heatmapPng: Buffer
): Promise<Buffer> {
  return sharp(rgbPng)
    .composite([{ input: heatmapPng, blend: "over" }])
    .png()
    .toBuffer();
}
