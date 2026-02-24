import type { NdviResult } from "@/types";

/**
 * Calculate per-pixel NDVI from red and NIR channels, masked to a building polygon.
 *
 * NDVI = (NIR - Red) / (NIR + Red), range [-1, 1].
 * Pixels outside the mask are set to NaN.
 */
export function calculateNdvi(
  redChannel: Uint8Array,
  nirChannel: Uint8Array,
  mask: Uint8Array,
  width: number,
  height: number,
  threshold: number
): NdviResult {
  const totalPixels = width * height;
  const values = new Float32Array(totalPixels);
  const maskedValues: number[] = [];

  for (let i = 0; i < totalPixels; i++) {
    if (mask[i] === 0) {
      values[i] = NaN;
      continue;
    }

    const nir = nirChannel[i];
    const red = redChannel[i];
    const sum = nir + red;

    const ndvi = sum === 0 ? 0 : (nir - red) / sum;
    values[i] = ndvi;
    maskedValues.push(ndvi);
  }

  const pixelCount = maskedValues.length;

  if (pixelCount === 0) {
    return {
      values,
      mean: 0,
      max: 0,
      median: 0,
      vegetationCoverage: 0,
      pixelCount: 0,
      vegetationPixelCount: 0,
    };
  }

  let sum = 0;
  let max = -Infinity;
  let vegetationPixelCount = 0;

  for (let i = 0; i < pixelCount; i++) {
    const v = maskedValues[i];
    sum += v;
    if (v > max) max = v;
    if (v > threshold) vegetationPixelCount++;
  }

  const mean = sum / pixelCount;

  maskedValues.sort((a, b) => a - b);
  const mid = Math.floor(pixelCount / 2);
  const median =
    pixelCount % 2 === 0
      ? (maskedValues[mid - 1] + maskedValues[mid]) / 2
      : maskedValues[mid];

  const vegetationCoverage = vegetationPixelCount / pixelCount;

  return {
    values,
    mean,
    max,
    median,
    vegetationCoverage,
    pixelCount,
    vegetationPixelCount,
  };
}
