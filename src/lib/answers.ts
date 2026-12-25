import {
  filledNonExampleZones,
  placedNonExampleLabels,
  questionPointCount,
  scorableColorZones,
  scorablePinLabels,
} from "@/lib/imageScoring";
import type {
  ExamData,
  ExamPart,
  Question,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";

/** True when an answer has content (non-empty text, list, map or colour zone). */
export function isAnswerFilled(value: UserAnswer | undefined): boolean {
  if (value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) {
    return value.some((entry) => entry.trim().length > 0);
  }
  return Object.values(value).some((entry) => {
    if (typeof entry === "string") return entry.trim().length > 0;
    return Boolean(entry.color) || (entry.text ?? "").trim().length > 0;
  });
}

/**
 * Answered points of one question. Image questions count every filled
 * non-example label/zone (distractors included) capped at the scorable count,
 * so progress never reveals which item is a distractor.
 */
export function questionAnsweredPoints(
  question: Question,
  answer: UserAnswer | undefined,
): number {
  if (question.type === "image_pin_matching") {
    return Math.min(
      placedNonExampleLabels(question, answer),
      scorablePinLabels(question).length,
    );
  }
  if (question.type === "image_color_drop") {
    return Math.min(
      filledNonExampleZones(question, answer),
      scorableColorZones(question).length,
    );
  }
  return isAnswerFilled(answer) ? questionPointCount(question) : 0;
}

/** Total points of one part (image questions: one point per item). */
export function getPartTotal(part: ExamPart): number {
  return part.questions.reduce(
    (sum, question) => sum + questionPointCount(question),
    0,
  );
}

/** Answered/total points of one part, plus whether it is fully answered. */
export interface PartProgress {
  answered: number;
  total: number;
  complete: boolean;
}

/** Completion of one part, used by the part tabs and the submit check. */
export function getPartProgress(
  part: ExamPart,
  answers: UserAnswersMap,
): PartProgress {
  const total = getPartTotal(part);
  const answered = part.questions.reduce(
    (sum, question) =>
      sum + questionAnsweredPoints(question, answers[question.id]),
    0,
  );
  return { answered, total, complete: total > 0 && answered >= total };
}

/** Points answered across the whole exam. */
export function countAnswered(exam: ExamData, answers: UserAnswersMap): number {
  return exam.parts.reduce(
    (sum, part) => sum + getPartProgress(part, answers).answered,
    0,
  );
}

/** Total points across all parts. */
export function countQuestions(exam: ExamData): number {
  return exam.parts.reduce((sum, part) => sum + getPartTotal(part), 0);
}

/** A part that still has unanswered points before submitting. */
export interface MissingPart {
  /** Zero-based index in `exam.parts`, used as the jump target. */
  index: number;
  /** Unanswered points still open in this part. */
  missing: number;
  /** Total points of this part. */
  total: number;
}

/**
 * Parts with unanswered points, in exam order. The submit check lists them so
 * the student can jump straight back before confirming.
 */
export function findMissingParts(
  exam: ExamData,
  answers: UserAnswersMap,
): MissingPart[] {
  const missingParts: MissingPart[] = [];

  exam.parts.forEach((part, index) => {
    const { answered, total } = getPartProgress(part, answers);
    if (total > 0 && answered < total) {
      missingParts.push({ index, missing: total - answered, total });
    }
  });

  return missingParts;
}