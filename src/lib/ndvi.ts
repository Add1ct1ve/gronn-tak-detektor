import type { VegetationResult } from "@/types";

/**
 * Calculate per-pixel Excess Green Index (ExG) from RGB data, masked to a building polygon.
 *
 * ExG = 2*g - r - b where r = R/(R+G+B), g = G/(R+G+B), b = B/(R+G+B).
 * Range [-1, 1]. Positive values indicate green vegetation.
 * Pixels outside the mask are set to NaN.
 */
export function calculateVegetationIndex(
  rgbData: Uint8Array,
  mask: Uint8Array,
  width: number,
  height: number,
  threshold: number
): VegetationResult {
  const totalPixels = width * height;
  const values = new Float32Array(totalPixels);
  const maskedValues: number[] = [];

  for (let i = 0; i < totalPixels; i++) {
    if (mask[i] === 0) {
      values[i] = NaN;
      continue;
    }

    const R = rgbData[i * 3];
    const G = rgbData[i * 3 + 1];
    const B = rgbData[i * 3 + 2];
    const sum = R + G + B;

    let exg: number;
    if (sum === 0) {
      exg = 0;
    } else {
      const r = R / sum;
      const g = G / sum;
      const b = B / sum;
      exg = 2 * g - r - b;
    }

    values[i] = exg;
    maskedValues.push(exg);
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

  let total = 0;
  let max = -Infinity;
  let vegetationPixelCount = 0;

  for (let i = 0; i < pixelCount; i++) {
    const v = maskedValues[i];
    total += v;
    if (v > max) max = v;
    if (v > threshold) vegetationPixelCount++;
  }

  const mean = total / pixelCount;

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
