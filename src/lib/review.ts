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
  /** Per-question picture shown inline as a thumbnail when not a shared page. */
  imagePath?: string;
  imageSize?: ImageSize;
  zoomable?: boolean;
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
      if (question.type === "image_pin_matching") {
        review.push(
          ...buildPinReview(question, answer).map((item) => ({
            ...item,
            partId: part.id,
            partTitle: part.title,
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
          })),
        );
        continue;
      }
      review.push({
        id: question.id,
        number: question.number,
        partId: part.id,
        partTitle: part.title,
        isCorrect: isQuestionCorrect(question, answer),
        userAnswer: describeUserAnswer(question, answer),
        correctAnswer: describeCorrectAnswer(question),
        imagePath: question.imagePath,
        imageSize: question.imageSize,
        zoomable: question.zoomable,
      });
    }
  }

  return review;
}
