import {
  BOUNDS_EPSILON,
  HEX_COLOR,
  isNonEmptyString,
  isPercent,
  validateCommon,
} from "@/lib/examValidateCommon";
import { scorableColorZones } from "@/lib/imageScoring";
import type { ImageColorDropQuestion } from "@/types/exam";

/** Validates the palette of an `image_color_drop` question. */
function validatePalette(
  question: ImageColorDropQuestion,
  where: string,
  errors: string[],
): Set<string> {
  const paletteIds = new Set<string>();
  if (!Array.isArray(question.palette) || question.palette.length === 0) {
    errors.push(`${where}: "palette" must be a non-empty array`);
    return paletteIds;
  }
  question.palette.forEach((entry, index) => {
    if (!isNonEmptyString(entry?.id)) {
      errors.push(`${where}: palette[${index}].id is required`);
    } else if (paletteIds.has(entry.id)) {
      errors.push(`${where}: duplicate palette id "${entry.id}"`);
    } else {
      paletteIds.add(entry.id);
    }
    if (!isNonEmptyString(entry?.label)) {
      errors.push(`${where}: palette[${index}].label is required`);
    }
    if (typeof entry?.hex !== "string" || !HEX_COLOR.test(entry.hex)) {
      errors.push(`${where}: palette[${index}].hex must be a "#rrggbb" colour`);
    }
  });
  return paletteIds;
}

/** Validates one zone of an `image_color_drop` question. */
function validateZone(
  zone: ImageColorDropQuestion["zones"][number],
  at: string,
  paletteIds: Set<string>,
): string[] {
  const errors: string[] = [];
  const boundsOk =
    isPercent(zone.x) &&
    isPercent(zone.y) &&
    isPercent(zone.w) &&
    isPercent(zone.h);
  if (!boundsOk) {
    errors.push(`${at} x/y/w/h must be percentages 0-100`);
  } else if (
    zone.w <= 0 ||
    zone.h <= 0 ||
    zone.x + zone.w > 100 + BOUNDS_EPSILON ||
    zone.y + zone.h > 100 + BOUNDS_EPSILON
  ) {
    errors.push(`${at} must stay inside the image (x + w <= 100, y + h <= 100)`);
  }

  if (zone.kind !== "color" && zone.kind !== "text" && zone.kind !== "both") {
    errors.push(`${at}.kind must be "color", "text" or "both"`);
  }
  if (zone.isExample && zone.isDistractor) {
    errors.push(`${at} cannot be both an example and a distractor`);
  }

  const colorSlots: unknown = zone.acceptedColors;
  const textSlots: unknown = zone.acceptedTexts;
  let colorsOk = true;
  let textsOk = true;
  if (Array.isArray(colorSlots)) {
    for (const colorId of colorSlots) {
      if (typeof colorId !== "string" || !paletteIds.has(colorId)) {
        colorsOk = false;
        errors.push(
          `${at}.acceptedColors references unknown palette id "${String(colorId)}"`,
        );
      }
    }
  }
  if (Array.isArray(textSlots)) {
    for (const text of textSlots) {
      if (typeof text !== "string") {
        textsOk = false;
        errors.push(`${at}.acceptedTexts entries must be strings`);
      }
    }
  }

  if (zone.isDistractor) {
    // Decoy zones render like `color` zones and need no answer key.
    if (zone.kind !== "color") {
      errors.push(`${at} must use kind "color" when isDistractor is true`);
    }
  } else {
    const needsColor = zone.kind === "color" || zone.kind === "both";
    const needsText = zone.kind === "text" || zone.kind === "both";
    if (
      needsColor &&
      (!Array.isArray(colorSlots) || colorSlots.length === 0 || !colorsOk)
    ) {
      errors.push(`${at} needs acceptedColors (palette ids)`);
    }
    if (
      needsText &&
      (!Array.isArray(textSlots) ||
        !textSlots.some((text) => isNonEmptyString(text)) ||
        !textsOk)
    ) {
      errors.push(`${at} needs at least one non-blank acceptedTexts entry`);
    }
    if (zone.isExample) {
      if (
        needsColor &&
        (typeof zone.exampleColor !== "string" ||
          !paletteIds.has(zone.exampleColor))
      ) {
        errors.push(`${at} needs a valid exampleColor (palette id)`);
      }
      if (needsText && !isNonEmptyString(zone.exampleText)) {
        errors.push(`${at} needs an exampleText`);
      }
    }
  }

  if (
    zone.exampleColor !== undefined &&
    (typeof zone.exampleColor !== "string" ||
      !paletteIds.has(zone.exampleColor))
  ) {
    errors.push(`${at}.exampleColor must be a palette id`);
  }
  return errors;
}

/** Validates an `image_color_drop` question, palette included. */
export function validateColorQuestion(
  question: ImageColorDropQuestion,
  where: string,
): string[] {
  const errors = validateCommon(question, where);
  const paletteIds = validatePalette(question, where, errors);

  if (!Array.isArray(question.zones) || question.zones.length === 0) {
    errors.push(`${where}: "zones" must be a non-empty array`);
    return errors;
  }

  const zoneIds = new Set<string>();
  question.zones.forEach((zone, index) => {
    const at = `${where}: zones[${index}]`;
    if (!isNonEmptyString(zone?.id)) {
      errors.push(`${at}.id is required`);
      return;
    }
    if (zoneIds.has(zone.id)) {
      errors.push(`${at}: duplicate zone id "${zone.id}"`);
    }
    zoneIds.add(zone.id);
    errors.push(...validateZone(zone, at, paletteIds));
  });

  if (scorableColorZones(question).length === 0) {
    errors.push(`${where}: needs at least one scorable zone`);
  }

  return errors;
}
