import { resolveMcqOptionId } from "@/lib/answers";
import {
  countWords,
  getQuestionGradingStatus,
  getSubjectiveScoringConfig,
  isQuestionCorrect,
  isSubjectiveQuestion,
  type ManualGradesMap,
  type ManualQuestionGrade,
  type QuestionGradingStatus,
  type SubjectiveScoringFormat,
} from "@/lib/grading";
import { isPinAnswerMap } from "@/lib/imageScoring";
import { buildColorReview, buildPinReview } from "@/lib/reviewImage";
import type {
  ExamData,
  ImageSize,
  MatchingQuestion,
  McqQuestion,
  Question,
  TrueFalseQuestion,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";

export interface QuestionReview {
  id: string;
  number: number;
  partId?: string;
  partTitle?: string;
  isCorrect: boolean;
  /** Explicit grading lifecycle state (`correct`, `incorrect`, `unanswered`, `pending`, `graded`, `ungraded`). */
  status: QuestionGradingStatus;
  /** True when the question is a subjective/manual writing task. */
  isSubjective?: boolean;
  /** Word count for subjective writing responses. */
  wordCount?: number;
  /** Teacher manual grade when already evaluated. */
  manualGrade?: ManualQuestionGrade;
  /** Supported scoring format & bounds when `isSubjective` is true. */
  scoringFormat?: SubjectiveScoringFormat;
  maxManualScore?: number;
  /** The student's answer rendered as readable text. */
  userAnswer: string;
  /** The grading key rendered as readable text. */
  correctAnswer: string;
  /** Accepted answer alternatives when multiple valid answers exist. */
  acceptedAnswers?: string[];
  /** Verified source explanation; undefined when source content provides none. */
  explanation?: string;
  /** Per-question picture shown inline as a thumbnail when not a shared page. */
  imagePath?: string;
  imageSize?: ImageSize;
  zoomable?: boolean;
}

/**
 * Post-submission review item for Teacher-Associated Exam Simulation.
 * Strictly omits correct answers, accepted alternatives, and explanations
 * per the examination reporting policy.
 */
export interface RankedQuestionReview {
  id: string;
  number: number;
  partId?: string;
  partTitle?: string;
  isCorrect: boolean;
  status: QuestionGradingStatus;
  isSubjective?: boolean;
  wordCount?: number;
  userAnswer: string;
}

const NOT_ANSWERED = "Chưa trả lời";
const IMAGE_OPTION = "(Hình ảnh)";
const PAIR_SEPARATOR = "; ";

function trueFalseLabels(question: TrueFalseQuestion): [string, string] {
  return question.labels ?? ["Đúng", "Sai"];
}

function describeOption(question: McqQuestion, optionId: string): string {
  const resolvedId = resolveMcqOptionId(question, optionId) ?? optionId;
  const option = question.options.find((item) => item.id === resolvedId);
  if (!option) return optionId;
  return option.text.trim() || IMAGE_OPTION;
}

function describeMatching(
  question: MatchingQuestion,
  selection: Record<string, string>,
): string {
  const hasSelection = question.leftItems.some((left) =>
    Boolean(selection[left.id]),
  );
  if (!hasSelection) return NOT_ANSWERED;

  return question.leftItems
    .map((left) => {
      const right = question.rightItems.find(
        (item) => item.id === selection[left.id],
      );
      return `${left.text} → ${right ? right.text : NOT_ANSWERED}`;
    })
    .join(PAIR_SEPARATOR);
}

function describeUserAnswer(
  question: Question,
  answer: UserAnswer | undefined,
): string {
  if (answer === undefined) return NOT_ANSWERED;

  switch (question.type) {
    case "mcq":
      return typeof answer === "string" && answer
        ? describeOption(question, answer)
        : NOT_ANSWERED;

    case "true_false": {
      if (answer !== "true" && answer !== "false") return NOT_ANSWERED;
      const labels = trueFalseLabels(question);
      return answer === "true" ? labels[0] : labels[1];
    }

    case "fill_blank": {
      const trimmed = typeof answer === "string" ? answer.trim() : "";
      return trimmed || NOT_ANSWERED;
    }

    case "matching":
      return isPinAnswerMap(answer)
        ? describeMatching(question, answer)
        : NOT_ANSWERED;

    case "image_pin_matching":
    case "image_color_drop":
      // Expanded into per-item rows by buildPinReview / buildColorReview.
      return NOT_ANSWERED;
  }
}

export function describeCorrectAnswer(question: Question): string {
  if (isSubjectiveQuestion(question)) {
    return "Chấm thủ công bởi giáo viên";
  }

  switch (question.type) {
    case "mcq":
      return describeOption(question, question.answer);

    case "true_false": {
      const labels = trueFalseLabels(question);
      return question.answer === "true" ? labels[0] : labels[1];
    }

    case "fill_blank":
      return question.acceptedAnswers.join(" / ");

    case "matching":
      return question.leftItems
        .map((left) => {
          const right = question.rightItems.find(
            (item) => item.id === question.answers[left.id],
          );
          return `${left.text} → ${right ? right.text : ""}`;
        })
        .join(PAIR_SEPARATOR);

    case "image_pin_matching":
    case "image_color_drop":
      return "";
  }
}

export interface AnswerReviewOptions {
  /** Shows teacher-only zone notes; off for the student result screen. */
  showZoneNotes?: boolean;
  /** Manual grades saved by a teacher for subjective tasks. */
  manualGrades?: ManualGradesMap;
  /** True for anonymous Practice or Anonymous Simulation (marks subjective answers as ungraded rather than pending). */
  isAnonymous?: boolean;
}

/** Returns a trimmed verified explanation only when source content provides one. */
function verifiedExplanation(question: Question): string | undefined {
  if (typeof question.explanation !== "string") return undefined;
  const trimmed = question.explanation.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Builds a per-question review of the student's answers for the result screen or Studio detail. */
export function buildAnswerReview(
  exam: ExamData,
  answers: UserAnswersMap,
  options: AnswerReviewOptions = {},
): QuestionReview[] {
  const review: QuestionReview[] = [];

  for (const part of exam.parts) {
    for (const question of part.questions) {
      const answer = answers[question.id];
      const explanation = verifiedExplanation(question);
      if (question.type === "image_pin_matching") {
        review.push(
          ...buildPinReview(question, answer).map((item) => ({
            ...item,
            status: (item.userAnswer === NOT_ANSWERED
              ? "unanswered"
              : item.isCorrect
                ? "correct"
                : "incorrect") as QuestionGradingStatus,
            partId: part.id,
            partTitle: part.title,
            ...(explanation ? { explanation } : {}),
          })),
        );
        continue;
      }
      if (question.type === "image_color_drop") {
        review.push(
          ...buildColorReview(question, answer, options).map((item) => ({
            ...item,
            status: (item.userAnswer === NOT_ANSWERED
              ? "unanswered"
              : item.isCorrect
                ? "correct"
                : "incorrect") as QuestionGradingStatus,
            partId: part.id,
            partTitle: part.title,
            ...(explanation ? { explanation } : {}),
          })),
        );
        continue;
      }

      const subjective = isSubjectiveQuestion(question, part);
      const status = getQuestionGradingStatus(question, answer, {
        part,
        manualGrades: options.manualGrades,
        isAnonymous: options.isAnonymous,
      });
      const userAnswerText = describeUserAnswer(question, answer);
      const rawText = typeof answer === "string" ? answer : "";
      const scoringConfig = subjective
        ? getSubjectiveScoringConfig(exam, question)
        : null;
      const manualGrade = subjective
        ? options.manualGrades?.[question.id]
        : undefined;

      const acceptedAnswers =
        !subjective && question.type === "fill_blank"
          ? question.acceptedAnswers
              .map((entry) => entry.trim())
              .filter((entry) => entry.length > 0)
          : undefined;

      review.push({
        id: question.id,
        number: question.number,
        partId: part.id,
        partTitle: part.title,
        isCorrect: !subjective && isQuestionCorrect(question, answer, part),
        status,
        ...(subjective
          ? {
              isSubjective: true,
              wordCount: countWords(rawText),
              scoringFormat: scoringConfig?.scoringFormat,
              maxManualScore: scoringConfig?.max,
              ...(manualGrade ? { manualGrade } : {}),
            }
          : {}),
        userAnswer: userAnswerText,
        correctAnswer: subjective ? "" : describeCorrectAnswer(question),
        ...(acceptedAnswers && acceptedAnswers.length > 1
          ? { acceptedAnswers }
          : {}),
        ...(explanation ? { explanation } : {}),
        imagePath: question.imagePath,
        imageSize: question.imageSize,
        zoomable: question.zoomable,
      });
    }
  }

  return review;
}

/**
 * Builds a post-submission review for Teacher-Associated Exam Simulation from
 * the authoritative exam on the server. Intentionally omits expected answers,
 * accepted alternatives, and educational explanations per reporting policy.
 */
export function buildRankedAnswerReview(
  exam: ExamData,
  answers: UserAnswersMap,
  manualGrades?: ManualGradesMap,
): RankedQuestionReview[] {
  return buildAnswerReview(exam, answers, {
    manualGrades,
    isAnonymous: false,
  }).map((item) => ({
    id: item.id,
    number: item.number,
    ...(item.partId ? { partId: item.partId } : {}),
    ...(item.partTitle ? { partTitle: item.partTitle } : {}),
    isCorrect: item.isCorrect,
    status: item.status,
    ...(item.isSubjective
      ? { isSubjective: true, wordCount: item.wordCount }
      : {}),
    userAnswer: item.userAnswer,
  }));
}
