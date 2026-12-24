import {
  filledNonExampleZones,
  placedNonExampleLabels,
  questionPointCount,
  scorableColorZones,
  scorablePinLabels,
} from "@/lib/imageScoring";
import type { ExamData, UserAnswer, UserAnswersMap } from "@/types/exam";

/** True when an answer has content (non-empty text, map or colour zone). */
export function isAnswerFilled(value: UserAnswer | undefined): boolean {
  if (value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return Object.values(value).some((entry) => {
    if (typeof entry === "string") return entry.trim().length > 0;
    return Boolean(entry.color) || (entry.text ?? "").trim().length > 0;
  });
}

/**
 * Counts answered points. Image questions count every filled non-example
 * label/zone (distractors included) capped at the scorable count, so the
 * progress bar never reveals which item is a distractor.
 */
export function countAnswered(exam: ExamData, answers: UserAnswersMap): number {
  let count = 0;
  for (const part of exam.parts) {
    for (const question of part.questions) {
      const answer = answers[question.id];
      if (question.type === "image_pin_matching") {
        count += Math.min(
          placedNonExampleLabels(question, answer),
          scorablePinLabels(question).length,
        );
      } else if (question.type === "image_color_drop") {
        count += Math.min(
          filledNonExampleZones(question, answer),
          scorableColorZones(question).length,
        );
      } else if (isAnswerFilled(answer)) {
        count += question.points ?? 1;
      }
    }
  }
  return count;
}

/** Total points across all parts (image questions: one point per item). */
export function countQuestions(exam: ExamData): number {
  return exam.parts.reduce(
    (sum, part) =>
      sum +
      part.questions.reduce(
        (partSum, question) => partSum + questionPointCount(question),
        0,
      ),
    0,
  );
}
