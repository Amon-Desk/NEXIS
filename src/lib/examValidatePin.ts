import {
  hasProperty,
  isNonEmptyString,
  isPercent,
  validateCommon,
} from "@/lib/examValidateCommon";
import { scorablePinLabels } from "@/lib/imageScoring";
import type { ImagePinMatchingQuestion } from "@/types/exam";

/** Validates an `image_pin_matching` question. */
export function validatePinQuestion(
  question: ImagePinMatchingQuestion,
  where: string,
): string[] {
  const errors = validateCommon(question, where);

  if (!Array.isArray(question.labels) || question.labels.length === 0) {
    errors.push(`${where}: "labels" must be a non-empty array`);
  }
  if (!Array.isArray(question.targets) || question.targets.length === 0) {
    errors.push(`${where}: "targets" must be a non-empty array`);
  }
  if (!Array.isArray(question.labels) || !Array.isArray(question.targets)) {
    return errors;
  }

  const labelIds = new Set<string>();
  question.labels.forEach((label, index) => {
    if (!isNonEmptyString(label?.id)) {
      errors.push(`${where}: labels[${index}].id is required`);
      return;
    }
    if (labelIds.has(label.id)) {
      errors.push(`${where}: duplicate label id "${label.id}"`);
    }
    labelIds.add(label.id);
    if (!isNonEmptyString(label?.text)) {
      errors.push(`${where}: labels[${index}].text is required`);
    }
  });

  const targetIds = new Set<string>();
  question.targets.forEach((target, index) => {
    if (!isNonEmptyString(target?.id)) {
      errors.push(`${where}: targets[${index}].id is required`);
      return;
    }
    if (targetIds.has(target.id)) {
      errors.push(`${where}: duplicate target id "${target.id}"`);
    }
    targetIds.add(target.id);
    if (!isPercent(target?.x) || !isPercent(target?.y)) {
      errors.push(`${where}: targets[${index}] x/y must be percentages 0-100`);
    }
  });

  const rawAnswers: unknown = question.answers;
  if (
    typeof rawAnswers !== "object" ||
    rawAnswers === null ||
    Array.isArray(rawAnswers)
  ) {
    errors.push(`${where}: "answers" must be an object`);
    return errors;
  }
  const answers = rawAnswers as Record<string, unknown>;

  const targetOwner = new Map<string, string>();
  for (const [labelId, targetId] of Object.entries(answers)) {
    if (!labelIds.has(labelId)) {
      errors.push(`${where}: answers references unknown label "${labelId}"`);
    }
    if (typeof targetId !== "string" || !targetIds.has(targetId)) {
      errors.push(`${where}: answers["${labelId}"] references unknown target`);
      continue;
    }
    const owner = targetOwner.get(targetId);
    if (owner) {
      errors.push(
        `${where}: target "${targetId}" is assigned to both "${owner}" and "${labelId}"`,
      );
    } else {
      targetOwner.set(targetId, labelId);
    }
  }

  for (const label of question.labels) {
    if (
      label?.isExample &&
      isNonEmptyString(label.id) &&
      !hasProperty(answers, label.id)
    ) {
      errors.push(`${where}: example label "${label.id}" needs an answers entry`);
    }
  }

  if (scorablePinLabels(question).length === 0) {
    errors.push(`${where}: needs at least one tested (non-example) label`);
  }

  return errors;
}
