import { scoreImageQuestion } from "@/lib/imageScoring";
import type { ExamData, Question, UserAnswer, UserAnswersMap } from "@/types/exam";

export const SHOW_CORRECT_ANSWERS = true;

export interface GradeResult {
  score: number;
  total: number;
  wrongQuestions: string;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function isStringRecord(
  value: UserAnswer | undefined,
): value is Record<string, string> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === "string")
  );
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
      if (!isStringRecord(answer)) return false;
      if (question.leftItems.length === 0) return false;
      // All-or-nothing: every pair must match the answer key.
      return question.leftItems.every((left) => {
        const expected = question.answers[left.id];
        return expected !== undefined && answer[left.id] === expected;
      });
    }

    case "image_pin_matching":
    case "image_color_drop": {
      const result = scoreImageQuestion(question, answer);
      return result.total > 0 && result.earned === result.total;
    }
  }
}

/** Grades an exam client-side. Answers are keyed by question id. */
export function gradeExam(
  exam: ExamData,
  answers: UserAnswersMap,
): GradeResult {
  let score = 0;
  let total = 0;
  const wrong: string[] = [];

  for (const part of exam.parts) {
    for (const question of part.questions) {
      if (
        question.type === "image_pin_matching" ||
        question.type === "image_color_drop"
      ) {
        const result = scoreImageQuestion(question, answers[question.id]);
        total += result.total;
        score += result.earned;
        for (const index of result.wrongIndexes) {
          wrong.push(`Q${question.number + index}`);
        }
        continue;
      }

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

export function formatScore(score: number): string {
  const rounded = Math.round(score * 100) / 100;
  return String(rounded).replace(".", ",");
}
