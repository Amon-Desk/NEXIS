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
    errors.push(`${where}: thiếu "labels" (mảng không được rỗng)`);
  }
  if (!Array.isArray(question.targets) || question.targets.length === 0) {
    errors.push(`${where}: thiếu "targets" (mảng không được rỗng)`);
  }
  if (!Array.isArray(question.labels) || !Array.isArray(question.targets)) {
    return errors;
  }

  const labelIds = new Set<string>();
  question.labels.forEach((label, index) => {
    if (!isNonEmptyString(label?.id)) {
      errors.push(`${where}: thiếu labels[${index}].id`);
      return;
    }
    if (labelIds.has(label.id)) {
      errors.push(`${where}: trùng id nhãn "${label.id}"`);
    }
    labelIds.add(label.id);
    if (!isNonEmptyString(label?.text)) {
      errors.push(`${where}: thiếu labels[${index}].text`);
    }
  });

  const targetIds = new Set<string>();
  question.targets.forEach((target, index) => {
    if (!isNonEmptyString(target?.id)) {
      errors.push(`${where}: thiếu targets[${index}].id`);
      return;
    }
    if (targetIds.has(target.id)) {
      errors.push(`${where}: trùng id điểm "${target.id}"`);
    }
    targetIds.add(target.id);
    if (!isPercent(target?.x) || !isPercent(target?.y)) {
      errors.push(`${where}: targets[${index}] x/y phải là phần trăm 0-100`);
    }
  });

  const rawAnswers: unknown = question.answers;
  if (
    typeof rawAnswers !== "object" ||
    rawAnswers === null ||
    Array.isArray(rawAnswers)
  ) {
    errors.push(`${where}: "answers" phải là object`);
    return errors;
  }
  const answers = rawAnswers as Record<string, unknown>;

  const targetOwner = new Map<string, string>();
  for (const [labelId, targetId] of Object.entries(answers)) {
    if (!labelIds.has(labelId)) {
      errors.push(`${where}: answers tham chiếu nhãn không tồn tại "${labelId}"`);
    }
    if (typeof targetId !== "string" || !targetIds.has(targetId)) {
      errors.push(
        `${where}: answers["${labelId}"] tham chiếu điểm không tồn tại`,
      );
      continue;
    }
    const owner = targetOwner.get(targetId);
    if (owner) {
      errors.push(
        `${where}: điểm "${targetId}" bị gán cho cả "${owner}" và "${labelId}"`,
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
      errors.push(`${where}: nhãn ví dụ "${label.id}" cần một mục trong answers`);
    }
  }

  if (scorablePinLabels(question).length === 0) {
    errors.push(`${where}: cần ít nhất một nhãn được chấm (không phải ví dụ)`);
  }

  return errors;
}
