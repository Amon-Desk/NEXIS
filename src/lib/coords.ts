/** Minimum zone size in percent so a zone stays visible and clickable. */
export const MIN_ZONE_SIZE = 2;

export interface PercentRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rounds a percentage to one decimal place. */
export function roundPercent(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Clamps a percentage into 0-100 with one decimal place. */
export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return roundPercent(Math.min(100, Math.max(0, value)));
}

/** Clamps a top-left rect so it stays fully inside the 0-100% image box. */
export function clampRect(rect: PercentRect): PercentRect {
  const w = roundPercent(Math.min(100, Math.max(MIN_ZONE_SIZE, rect.w)));
  const h = roundPercent(Math.min(100, Math.max(MIN_ZONE_SIZE, rect.h)));
  const x = clampPercent(Math.min(Math.max(0, rect.x), 100 - w));
  const y = clampPercent(Math.min(Math.max(0, rect.y), 100 - h));
  return { x, y, w, h };
}
