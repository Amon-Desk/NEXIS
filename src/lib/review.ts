import { isQuestionCorrect } from "@/lib/grading";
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
 * Post-submission review item for Ranked Test Mode.
 * Strictly omits correct answers, accepted alternatives, and explanations
 * per the ranked examination review policy.
 */
export interface RankedQuestionReview {
  id: string;
  number: number;
  partId?: string;
  partTitle?: string;
  isCorrect: boolean;
  userAnswer: string;
}

const NOT_ANSWERED = "Chưa trả lời";
const IMAGE_OPTION = "(Hình ảnh)";
const PAIR_SEPARATOR = "; ";

function trueFalseLabels(question: TrueFalseQuestion): [string, string] {
  return question.labels ?? ["Đúng", "Sai"];
}

function describeOption(question: McqQuestion, optionId: string): string {
  const option = question.options.find((item) => item.id === optionId);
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
}

/** Returns a trimmed verified explanation only when source content provides one. */
function verifiedExplanation(question: Question): string | undefined {
  if (typeof question.explanation !== "string") return undefined;
  const trimmed = question.explanation.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Builds a per-question review of the student's answers for the result screen. */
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
            partId: part.id,
            partTitle: part.title,
            ...(explanation ? { explanation } : {}),
          })),
        );
        continue;
      }
      const acceptedAnswers =
        question.type === "fill_blank"
          ? question.acceptedAnswers
              .map((entry) => entry.trim())
              .filter((entry) => entry.length > 0)
          : undefined;
      review.push({
        id: question.id,
        number: question.number,
        partId: part.id,
        partTitle: part.title,
        isCorrect: isQuestionCorrect(question, answer),
        userAnswer: describeUserAnswer(question, answer),
        correctAnswer: describeCorrectAnswer(question),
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
 * Builds a post-submission review for Ranked Test Mode from the authoritative
 * exam on the server. Intentionally omits expected answers, accepted
 * alternatives, and educational explanations per ranked review policy.
 */
export function buildRankedAnswerReview(
  exam: ExamData,
  answers: UserAnswersMap,
): RankedQuestionReview[] {
  return buildAnswerReview(exam, answers).map((item) => ({
    id: item.id,
    number: item.number,
    ...(item.partId ? { partId: item.partId } : {}),
    ...(item.partTitle ? { partTitle: item.partTitle } : {}),
    isCorrect: item.isCorrect,
    userAnswer: item.userAnswer,
  }));
}
