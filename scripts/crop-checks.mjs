/**
 * `imageCrop` checks used by the catalog build.
 *
 * Crops are percentages of the ORIGINAL image, so pin and zone coordinates
 * keep pointing at the original image and a crop only changes the visible
 * window. Bounds problems throw; pins or zones left outside the crop only
 * warn, because the crop can still be adjusted by the exam author.
 */

const CROP_EDGE_EPSILON = 0.5; // tolerance for "x + w <= 100" style checks
const CROP_INSIDE_EPSILON = 0.01; // tolerance for pins/zones on the crop edge

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/** Returns the problems of one `imageCrop` rectangle; empty when valid. */
function cropProblems(crop) {
  if (!crop || typeof crop !== "object" || Array.isArray(crop)) {
    return ["imageCrop must be an object with numeric x, y, w and h"];
  }
  if (!["x", "y", "w", "h"].every((key) => isFiniteNumber(crop[key]))) {
    return ["imageCrop x, y, w and h must be finite numbers"];
  }
  const problems = [];
  if (crop.x < 0 || crop.x >= 100) {
    problems.push(`x=${crop.x} must satisfy 0 <= x < 100`);
  }
  if (crop.y < 0 || crop.y >= 100) {
    problems.push(`y=${crop.y} must satisfy 0 <= y < 100`);
  }
  if (crop.w <= 0) problems.push(`w=${crop.w} must be > 0`);
  if (crop.h <= 0) problems.push(`h=${crop.h} must be > 0`);
  if (crop.x + crop.w > 100 + CROP_EDGE_EPSILON) {
    problems.push(`x + w=${crop.x + crop.w} must be <= 100`);
  }
  if (crop.y + crop.h > 100 + CROP_EDGE_EPSILON) {
    problems.push(`y + h=${crop.y + crop.h} must be <= 100`);
  }
  return problems;
}

/** Collects one warning per pin or zone that `crop` would hide. */
function cropWarnings(crop, question, where) {
  const isPin = question?.type === "image_pin_matching";
  const isZone = question?.type === "image_color_drop";
  if (!isPin && !isZone) return [];
  const inside = (x, y) =>
    x >= crop.x - CROP_INSIDE_EPSILON &&
    x <= crop.x + crop.w + CROP_INSIDE_EPSILON &&
    y >= crop.y - CROP_INSIDE_EPSILON &&
    y <= crop.y + crop.h + CROP_INSIDE_EPSILON;
  const items = (isPin ? question.targets : question.zones) ?? [];
  const warnings = [];
  for (const item of Array.isArray(items) ? items : []) {
    const visible = isPin
      ? inside(item?.x, item?.y)
      : inside(item?.x, item?.y) && inside(item?.x + item?.w, item?.y + item?.h);
    if (!visible) {
      const kind = isPin ? "pin" : "zone";
      warnings.push(`${where}: ${kind} "${item?.id}" falls outside imageCrop`);
    }
  }
  return warnings;
}

/**
 * Validates every `imageCrop` of an exam: throws on a malformed crop and
 * returns soft warnings for pins/zones that fall outside a crop.
 */
export function checkExamCrops(exam, label) {
  const warnings = [];
  const assertCrop = (crop, where) => {
    if (crop === undefined) return;
    const problems = cropProblems(crop);
    if (problems.length > 0) throw new Error(`${where}: ${problems.join("; ")}`);
  };
  const parts = Array.isArray(exam?.parts) ? exam.parts : [];
  parts.forEach((part, partIndex) => {
    const partWhere = `${label}: part #${partIndex + 1}`;
    assertCrop(part?.imageCrop, `${partWhere} imageCrop`);
    const questions = Array.isArray(part?.questions) ? part.questions : [];
    questions.forEach((question, questionIndex) => {
      const where = `${partWhere} question #${questionIndex + 1} (${question?.type})`;
      assertCrop(question?.imageCrop, `${where} imageCrop`);
      for (const [scope, crop] of [
        ["part", part?.imageCrop],
        ["question", question?.imageCrop],
      ]) {
        if (crop && cropProblems(crop).length === 0) {
          warnings.push(...cropWarnings(crop, question, `${where} ${scope} crop`));
        }
      }
    });
  });
  return warnings;
}
