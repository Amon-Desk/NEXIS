import type {
  ExamData,
  Question,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";

/** Toggle for showing correct answers on the result screen. */
export const SHOW_CORRECT_ANSWERS = true;

export interface GradeResult {
  score: number;
  total: number;
  /** Comma-separated wrong question numbers, e.g. "Q2, Q4"; empty when none. */
  wrongQuestions: string;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function isMatchingAnswer(
  value: UserAnswer | undefined,
): value is Record<string, string> {
  return typeof value === "object" && value !== null;
}

/** Returns true when a single question is answered correctly. */
export function isQuestionCorrect(
  question: Question,
  answer: UserAnswer | undefined,
): boolean {
  switch (question.type) {
    case "mcq":
    case "true_false":
      return typeof answer === "string" && answer === question.answer;

    case "fill_blank": {
      if (typeof answer !== "string") return false;
      const given = normalizeText(answer);
      if (!given) return false;
      return question.acceptedAnswers.some(
        (accepted) => normalizeText(accepted) === given,
      );
    }

    case "matching": {
      if (!isMatchingAnswer(answer)) return false;
      if (question.leftItems.length === 0) return false;
      // All-or-nothing: every pair must match the answer key.
      return question.leftItems.every((left) => {
        const expected = question.answers[left.id];
        return expected !== undefined && answer[left.id] === expected;
      });
    }
  }
}

/** Grades an exam client-side. Answers are keyed by question id. */
export function gradeExam(exam: ExamData, answers: UserAnswersMap): GradeResult {
  let score = 0;
  let total = 0;
  const wrong: string[] = [];

  for (const part of exam.parts) {
    for (const question of part.questions) {
      const points = question.points ?? 1;
      total += points;

      if (isQuestionCorrect(question, answers[question.id])) {
        score += points;
      } else {
        wrong.push(`Q${question.number}`);
      }
    }
  }

  return { score, total, wrongQuestions: wrong.join(", ") };
}

/** Formats a score with a comma decimal separator (7.5 -> "7,5", 8 -> "8"). */
export function formatScore(score: number): string {
  const rounded = Math.round(score * 100) / 100;
  return String(rounded).replace(".", ",");
}
