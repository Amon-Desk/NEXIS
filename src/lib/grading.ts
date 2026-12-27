import { isAnswerFilled, resolveMcqOptionId } from "@/lib/answers";
import { normalizeShortText, scoreImageQuestion } from "@/lib/imageScoring";
import type {
  ExamData,
  ExamPart,
  Question,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";

export const SHOW_CORRECT_ANSWERS = true;

/** Matches legacy answer-key markers indicating manual teacher grading. */
export const MANUAL_GRADING_RE = /manual\s+(?:teacher\s+)?grading|teacher\s+review/i;

/**
 * Explicit grading lifecycle state for an individual question response:
 * - Objective questions: `correct`, `incorrect`, `unanswered`.
 * - Subjective/manual questions: `unanswered`, `pending` (awaiting teacher),
 *   `graded` (manually evaluated by teacher), or `ungraded` (anonymous practice/simulation).
 */
export type QuestionGradingStatus =
  | "correct"
  | "incorrect"
  | "unanswered"
  | "pending"
  | "graded"
  | "ungraded";

export const GRADING_STATUS_LABELS: Record<QuestionGradingStatus, string> = {
  correct: "Đúng",
  incorrect: "Sai",
  unanswered: "Chưa trả lời",
  pending: "Chờ chấm",
  graded: "Đã chấm",
  ungraded: "Chưa chấm điểm",
};

export type SubjectiveScoringFormat = "ielts_band" | "points";

export interface ManualQuestionGrade {
  score: number;
  maxScore: number;
  scoringFormat: SubjectiveScoringFormat;
  feedback?: string;
  gradedAt: string;
  gradedBy?: string;
}

export type ManualGradesMap = Record<string, ManualQuestionGrade>;

export interface ManualGradeHistoryEntry {
  questionId: string;
  questionNumber: number;
  score: number;
  maxScore: number;
  scoringFormat: SubjectiveScoringFormat;
  feedback?: string;
  gradedAt: string;
  gradedBy: string;
}

export interface SubjectiveScoringConfig {
  scoringFormat: SubjectiveScoringFormat;
  min: number;
  max: number;
  step: number;
  label: string;
}

export interface GradeResult {
  /**
   * Primary score:
   * - For standard exams: `objectiveScore` + graded manual score (when finalized/graded).
   * - For IELTS: strictly the objective (Listening/Reading) raw score so
   *   Listening, Reading and Writing are never combined into an arbitrary raw sum.
   */
  score: number;
  /**
   * Primary total corresponding to `score` (never includes ungraded pending tasks
   * as zero-score incorrect answers; for IELTS, strictly `objectiveTotal`).
   */
  total: number;
  /** Automatically graded objective score. */
  objectiveScore: number;
  /** Automatically graded objective maximum points. */
  objectiveTotal: number;
  /** Sum of manually graded subjective scores (null when none graded yet). */
  manualScore: number | null;
  /** Maximum points across subjective tasks (null for IELTS band tasks or when none exist). */
  manualTotal: number | null;
  /** Number of submitted subjective responses awaiting teacher evaluation. */
  pendingManualCount: number;
  /** Number of manually graded subjective responses. */
  gradedManualCount: number;
  /** Total subjective tasks present in this exam. */
  subjectiveCount: number;
  /** IDs of submitted subjective questions currently awaiting manual grading. */
  pendingQuestionIds: string[];
  /** IDs of unanswered subjective questions. */
  unansweredSubjectiveIds: string[];
  /** True when at least one submitted subjective task still requires teacher grading. */
  hasPendingManual: boolean;
  /** Comma-separated list of wrong objective question numbers (never includes pending subjective tasks). */
  wrongQuestions: string;
}

function normalizeText(value: string): string {
  return normalizeShortText(value);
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

/** True when the exam belongs to IELTS (Listening/Reading/Writing scored separately). */
export function isIeltsExam(exam: Pick<ExamData, "id" | "level">): boolean {
  return exam.level === "ielts" || /^ie\d/i.test(exam.id);
}

/** Counts whitespace-delimited words in a student writing response. */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Returns true when a question requires manual teacher grading rather than
 * deterministic answer-key matching (e.g. IELTS Writing Task 1 & 2, KET
 * extended writing tasks, essays, or any question marked for manual grading).
 */
export function isSubjectiveQuestion(
  question: Question,
  part?: ExamPart,
): boolean {
  if (question.type !== "fill_blank") return false;
  if (
    question.ui?.manualGrading === true ||
    part?.ui?.manualGrading === true ||
    question.optionStyle === "long_form_writing" ||
    part?.optionStyle === "long_form_writing"
  ) {
    return true;
  }
  if (question.acceptedAnswers.length === 0) {
    return true;
  }
  return question.acceptedAnswers.some((accepted) =>
    MANUAL_GRADING_RE.test(accepted),
  );
}

/** Returns the supported manual scoring format and bounds for a subjective question. */
export function getSubjectiveScoringConfig(
  exam: Pick<ExamData, "id" | "level">,
  question: Question,
): SubjectiveScoringConfig {
  if (isIeltsExam(exam)) {
    return {
      scoringFormat: "ielts_band",
      min: 0,
      max: 9,
      step: 0.5,
      label: "Band (0–9)",
    };
  }
  const max =
    typeof question.points === "number" && question.points > 0
      ? question.points
      : exam.level === "ket"
        ? 15
        : exam.level === "flyers"
          ? 5
          : exam.level === "movers"
            ? 1
            : 10;
  return {
    scoringFormat: "points",
    min: 0,
    max,
    step: 0.5,
    label: `Điểm (0–${max})`,
  };
}

/** Returns true when a single objective question is answered correctly. */
export function isQuestionCorrect(
  question: Question,
  answer: UserAnswer | undefined,
  part?: ExamPart,
): boolean {
  if (isSubjectiveQuestion(question, part)) return false;

  switch (question.type) {
    case "mcq":
      return resolveMcqOptionId(question, answer) === question.answer;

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

/**
 * Resolves the explicit grading status for one question.
 * - Never classifies a submitted subjective response as `incorrect`.
 * - Distinguishes `unanswered` from `pending` (awaiting teacher) and `ungraded`
 *   (anonymous practice/simulation where no teacher exists).
 */
export function getQuestionGradingStatus(
  question: Question,
  answer: UserAnswer | undefined,
  options: {
    part?: ExamPart;
    manualGrades?: ManualGradesMap;
    isAnonymous?: boolean;
  } = {},
): QuestionGradingStatus {
  const filled = isAnswerFilled(answer);
  if (isSubjectiveQuestion(question, options.part)) {
    const manual = options.manualGrades?.[question.id];
    if (manual && Number.isFinite(manual.score)) {
      return "graded";
    }
    if (!filled) {
      return "unanswered";
    }
    return options.isAnonymous ? "ungraded" : "pending";
  }

  if (!filled) {
    return "unanswered";
  }
  return isQuestionCorrect(question, answer, options.part)
    ? "correct"
    : "incorrect";
}

/**
 * Grades an exam (objective tasks automatically; subjective tasks tracked as
 * pending or manually graded). Preserves IELTS separation so Listening,
 * Reading, and Writing are never merged into an arbitrary raw score.
 */
export function gradeExam(
  exam: ExamData,
  answers: UserAnswersMap,
  manualGrades: ManualGradesMap = {},
): GradeResult {
  const ielts = isIeltsExam(exam);
  let objectiveScore = 0;
  let objectiveTotal = 0;
  let manualScoreSum = 0;
  let manualTotalSum = 0;
  let gradedManualCount = 0;
  let subjectiveCount = 0;
  const pendingQuestionIds: string[] = [];
  const unansweredSubjectiveIds: string[] = [];
  const wrong: string[] = [];

  for (const part of exam.parts) {
    for (const question of part.questions) {
      if (isSubjectiveQuestion(question, part)) {
        subjectiveCount += 1;
        const answer = answers[question.id];
        const filled = isAnswerFilled(answer);
        const manual = manualGrades[question.id];
        const config = getSubjectiveScoringConfig(exam, question);

        if (manual && Number.isFinite(manual.score)) {
          gradedManualCount += 1;
          manualScoreSum += manual.score;
          if (!ielts) {
            manualTotalSum += manual.maxScore > 0 ? manual.maxScore : config.max;
          }
        } else if (filled) {
          pendingQuestionIds.push(question.id);
        } else {
          unansweredSubjectiveIds.push(question.id);
          if (!ielts) {
            manualTotalSum += config.max;
          }
        }
        continue;
      }

      if (
        question.type === "image_pin_matching" ||
        question.type === "image_color_drop"
      ) {
        const result = scoreImageQuestion(question, answers[question.id]);
        objectiveTotal += result.total;
        objectiveScore += result.earned;
        for (const index of result.wrongIndexes) {
          wrong.push(`Q${question.number + index}`);
        }
        continue;
      }

      const points = question.points ?? 1;
      objectiveTotal += points;

      if (isQuestionCorrect(question, answers[question.id], part)) {
        objectiveScore += points;
      } else {
        wrong.push(`Q${question.number}`);
      }
    }
  }

  const pendingManualCount = pendingQuestionIds.length;
  const hasPendingManual = pendingManualCount > 0;
  const manualScore =
    gradedManualCount > 0
      ? Math.round(manualScoreSum * 100) / 100
      : null;
  const manualTotal =
    !ielts && subjectiveCount > 0 && manualTotalSum > 0
      ? Math.round(manualTotalSum * 100) / 100
      : null;

  // Preserve IELTS scoring separation: never add Writing Band scores to Listening/Reading raw points.
  const score = ielts
    ? objectiveScore
    : Math.round((objectiveScore + (gradedManualCount > 0 ? manualScoreSum : 0)) * 100) / 100;
  const total = ielts
    ? objectiveTotal
    : objectiveTotal + (gradedManualCount > 0 ? manualTotalSum : 0);

  return {
    score,
    total,
    objectiveScore,
    objectiveTotal,
    manualScore,
    manualTotal,
    pendingManualCount,
    gradedManualCount,
    subjectiveCount,
    pendingQuestionIds,
    unansweredSubjectiveIds,
    hasPendingManual,
    wrongQuestions: wrong.join(", "),
  };
}

export function formatScore(score: number): string {
  const rounded = Math.round(score * 100) / 100;
  return String(rounded).replace(".", ",");
}
