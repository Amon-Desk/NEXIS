import type { ImageCrop, ImageSize } from "@/types/exam";

/**
 * Non-destructive crop helpers.
 *
 * Crops are percentages of the ORIGINAL image (0-100, origin top-left). Every
 * stored pin and colour-zone coordinate stays anchored to that original image,
 * so a crop only changes the visible window and never invalidates existing
 * exam JSON or Supabase `exam_overrides`.
 */

/** Crop that shows the whole image; used when no valid crop is configured. */
export const DEFAULT_CROP: ImageCrop = { x: 0, y: 0, w: 100, h: 100 };

/** Smallest crop span in percent so conversions never divide by zero. */
export const MIN_CROP_SIZE = 1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/**
 * Returns a crop that is safe to convert with: finite numbers, `0 <= x`,
 * `0 <= y`, `x + w <= 100`, `y + h <= 100` and a non-zero width/height.
 * Omitting the crop yields the full image.
 */
export function normalizeCrop(crop?: ImageCrop): ImageCrop {
  if (!crop) return { ...DEFAULT_CROP };

  const w = clamp(finiteOr(crop.w, DEFAULT_CROP.w), MIN_CROP_SIZE, 100);
  const h = clamp(finiteOr(crop.h, DEFAULT_CROP.h), MIN_CROP_SIZE, 100);
  const x = clamp(finiteOr(crop.x, DEFAULT_CROP.x), 0, 100 - w);
  const y = clamp(finiteOr(crop.y, DEFAULT_CROP.y), 0, 100 - h);

  return { x, y, w, h };
}

function roundSpan(value: number): number {
  return Math.round(value * 10) / 10;
}

function floorOrigin(value: number): number {
  return Math.floor(value * 10) / 10;
}

/**
 * Normalized crop rounded to one decimal place, safe to store: `0 <= x`,
 * `0 <= y`, `w, h >= MIN_CROP_SIZE`, `x + w <= 100` and `y + h <= 100`.
 * Used by the Teacher Studio crop tool, since the catalog build rejects a
 * stored crop whose edges leave the image.
 */
export function clampCrop(crop?: ImageCrop): ImageCrop {
  const region = normalizeCrop(crop);
  const w = clamp(roundSpan(region.w), MIN_CROP_SIZE, 100);
  const h = clamp(roundSpan(region.h), MIN_CROP_SIZE, 100);
  // Floor the origin so rounding the span can never push the box past 100%.
  const x = floorOrigin(Math.min(region.x, 100 - w));
  const y = floorOrigin(Math.min(region.y, 100 - h));
  return { x, y, w, h };
}

/** Returns the size when both dimensions are positive finite numbers. */
export function usableImageSize(size?: ImageSize): ImageSize | undefined {
  if (!size) return undefined;
  if (!Number.isFinite(size.width) || !Number.isFinite(size.height)) return undefined;
  if (size.width <= 0 || size.height <= 0) return undefined;
  return size;
}

/**
 * Maps a point in percent of the original image to percent of the cropped
 * view. Values outside 0-100 mean the point sits outside the visible crop.
 */
export function originalToCroppedPoint(
  x: number,
  y: number,
  crop?: ImageCrop,
): { x: number; y: number } {
  const region = normalizeCrop(crop);
  return {
    x: ((x - region.x) / region.w) * 100,
    y: ((y - region.y) / region.h) * 100,
  };
}

/** Maps a point in percent of the cropped view back to the original image. */
export function croppedToOriginalPoint(
  x: number,
  y: number,
  crop?: ImageCrop,
): { x: number; y: number } {
  const region = normalizeCrop(crop);
  return {
    x: region.x + (x / 100) * region.w,
    y: region.y + (y / 100) * region.h,
  };
}

/** Maps a rectangle in percent of the original image into the cropped view. */
export function originalToCroppedRect(
  rect: ImageCrop,
  crop?: ImageCrop,
): ImageCrop {
  const region = normalizeCrop(crop);
  const origin = originalToCroppedPoint(rect.x, rect.y, region);
  return {
    x: origin.x,
    y: origin.y,
    w: (rect.w / region.w) * 100,
    h: (rect.h / region.h) * 100,
  };
}

/** Maps a rectangle in percent of the cropped view back to the original. */
export function croppedToOriginalRect(
  rect: ImageCrop,
  crop?: ImageCrop,
): ImageCrop {
  const region = normalizeCrop(crop);
  const origin = croppedToOriginalPoint(rect.x, rect.y, region);
  return {
    x: origin.x,
    y: origin.y,
    w: (rect.w / 100) * region.w,
    h: (rect.h / 100) * region.h,
  };
}

/** Position/size in percent of the cropped frame for the full original image. */
export interface CroppedFrameGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Places the full original image inside a frame that shows only `crop`.
 * All values are percentages of the cropped frame; offsets may be negative.
 */
export function croppedFrameGeometry(crop?: ImageCrop): CroppedFrameGeometry {
  const region = normalizeCrop(crop);
  return {
    left: (-region.x / region.w) * 100,
    top: (-region.y / region.h) * 100,
    width: 10000 / region.w,
    height: 10000 / region.h,
  };
}

/**
 * Width/height ratio of the cropped region. Returns undefined while the
 * natural image size is still unknown, so callers can fall back to the
 * uncropped image instead of guessing an aspect ratio.
 */
export function croppedAspectRatio(
  size?: ImageSize,
  crop?: ImageCrop,
): number | undefined {
  const usable = usableImageSize(size);
  if (!usable) return undefined;
  const region = normalizeCrop(crop);
  return (usable.width * region.w) / (usable.height * region.h);
}
