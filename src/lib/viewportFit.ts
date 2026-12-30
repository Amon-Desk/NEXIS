/**
 * Pure contain-fit geometry for viewport-fitted interactive exam images.
 *
 * Interactive overlays (pins, colour zones) position themselves in percentages
 * of the rendered image box. Computing the exact aspect-preserving fitted size
 * lets the image and its overlay share identical pixel bounds, eliminating
 * letterbox drift across resizes, orientation changes and zoom levels.
 */

export interface FittedImageRect {
  /** Rendered image width in CSS pixels (fits within containerWidth). */
  width: number;
  /** Rendered image height in CSS pixels (fits within containerHeight). */
  height: number;
  /** Uniform scale factor (`rendered / natural`). */
  scale: number;
}

/**
 * Computes the largest aspect-preserving box for an image of
 * `naturalWidth x naturalHeight` inside `containerWidth x containerHeight`
 * using `contain` behavior (no cropping, no stretching, no overflow).
 *
 * Returns `null` when any dimension is missing or non-positive.
 */
export function computeContainSize(
  containerWidth: number,
  containerHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): FittedImageRect | null {
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return null;
  }

  const scale = Math.min(
    containerWidth / naturalWidth,
    containerHeight / naturalHeight,
  );
  const width = Math.max(1, Math.floor(naturalWidth * scale));
  const height = Math.max(1, Math.floor(naturalHeight * scale));

  return { width, height, scale };
}

/**
 * Picks a sensible default desktop left-pane width percentage based on the
 * stimulus image's natural aspect ratio so portrait/square YLE scenes do not
 * leave wide empty letterbox bars beside cramped answer controls.
 */
export function computeSmartHorizontalRatio(
  imageSize?: { width: number; height: number } | null,
  fallback = 56,
): number {
  if (
    !imageSize ||
    !Number.isFinite(imageSize.width) ||
    !Number.isFinite(imageSize.height) ||
    imageSize.width <= 0 ||
    imageSize.height <= 0
  ) {
    return fallback;
  }

  const aspect = imageSize.width / imageSize.height;
  if (aspect <= 1.15) return 54;
  if (aspect <= 1.5) return 60;
  return 65;
}
