/** Shared guards used by the coordinate-question validators. */

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;
export const BOUNDS_EPSILON = 0.01;

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isPercent(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

export function hasProperty(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** Checks the `id`, `number` and `prompt` fields every question needs. */
export function validateCommon(
  question: { id?: unknown; number?: unknown; prompt?: unknown },
  where: string,
): string[] {
  const errors: string[] = [];
  if (!isNonEmptyString(question?.id)) errors.push(`${where}: "id" is required`);
  if (
    typeof question?.number !== "number" ||
    !Number.isFinite(question.number) ||
    question.number <= 0
  ) {
    errors.push(`${where}: "number" must be a positive number`);
  }
  if (!isNonEmptyString(question?.prompt)) {
    errors.push(`${where}: "prompt" is required`);
  }
  return errors;
}
