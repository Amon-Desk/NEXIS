import type { ExamData, UserAnswer, UserAnswersMap } from "@/types/exam";

/** True when an answer has content (non-empty text or at least one filled pair). */
export function isAnswerFilled(value: UserAnswer | undefined): boolean {
  if (value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return Object.values(value).some((pair) => pair.trim().length > 0);
}

/** Counts how many questions of the exam have a non-empty answer. */
export function countAnswered(
  exam: ExamData,
  answers: UserAnswersMap,
): number {
  let count = 0;
  for (const part of exam.parts) {
    for (const question of part.questions) {
      if (isAnswerFilled(answers[question.id])) count += 1;
    }
  }
  return count;
}

/** Total number of questions across all parts. */
export function countQuestions(exam: ExamData): number {
  return exam.parts.reduce((sum, part) => sum + part.questions.length, 0);
}
