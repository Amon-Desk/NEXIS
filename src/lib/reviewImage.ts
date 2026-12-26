import {
  isColorDropAnswer,
  isPinAnswerMap,
  isZoneCorrect,
  scorableColorZones,
  scorablePinLabels,
  targetLetter,
} from "@/lib/imageScoring";
import type { QuestionReview } from "@/lib/review";
import type {
  ColorZoneAnswer,
  ImageColorDropQuestion,
  ImageColorZone,
  ImagePinMatchingQuestion,
  UserAnswer,
} from "@/types/exam";

const NOT_ANSWERED = "Chưa trả lời";
const PART_SEPARATOR = " · ";

/**
 * Name of a pin in the review. Unlike `zone.note` (which only names a zone and
 * is teacher-only), a pin note describes the picture location that is the
 * answer itself — the same role the accepted colour/text plays for a zone — so
 * students keep seeing it after submitting.
 */
function targetDescription(
  question: ImagePinMatchingQuestion,
  targetId: string | undefined,
): string {
  if (!targetId) return NOT_ANSWERED;
  const index = question.targets.findIndex((target) => target.id === targetId);
  if (index < 0) return NOT_ANSWERED;
  const target = question.targets[index];
  return target.note?.trim() || `Vị trí ${targetLetter(index)}`;
}

/** One review row per tested label; examples and distractors are skipped. */
export function buildPinReview(
  question: ImagePinMatchingQuestion,
  answer: UserAnswer | undefined,
): QuestionReview[] {
  const given = isPinAnswerMap(answer) ? answer : {};
  return scorablePinLabels(question).map((label, index) => {
    const expectedTarget = question.answers[label.id];
    const givenTarget = given[label.id];
    const correct = Boolean(expectedTarget) && givenTarget === expectedTarget;
    return {
      id: `${question.id}:${label.id}`,
      number: question.number + index,
      isCorrect: correct,
      status: !givenTarget ? "unanswered" : correct ? "correct" : "incorrect",
      userAnswer: `${label.text} → ${targetDescription(question, givenTarget)}`,
      correctAnswer: `${label.text} → ${targetDescription(question, expectedTarget)}`,
    };
  });
}

function paletteLabel(
  question: ImageColorDropQuestion,
  colorId: string,
): string {
  return (
    question.palette.find((entry) => entry.id === colorId)?.label ?? colorId
  );
}

function describeGiven(
  question: ImageColorDropQuestion,
  answer: ColorZoneAnswer | undefined,
): string {
  const color = answer?.color ? paletteLabel(question, answer.color) : "";
  const text = (answer?.text ?? "").trim();
  const parts = [color, text].filter((part) => part.length > 0);
  return parts.length > 0 ? parts.join(PART_SEPARATOR) : NOT_ANSWERED;
}

function describeAccepted(
  question: ImageColorDropQuestion,
  zone: ImageColorZone,
): string {
  const colors = (zone.acceptedColors ?? [])
    .map((id) => paletteLabel(question, id))
    .filter((label) => label.length > 0);
  const texts = (zone.acceptedTexts ?? [])
    .map((text) => text.trim())
    .filter((text) => text.length > 0);
  const parts: string[] = [];
  if (zone.kind !== "text" && colors.length > 0) {
    parts.push(`Màu: ${colors.join(" / ")}`);
  }
  if (zone.kind !== "color" && texts.length > 0) {
    parts.push(`Chữ: ${texts.join(" / ")}`);
  }
  return parts.join(PART_SEPARATOR) || NOT_ANSWERED;
}

export interface ColorReviewOptions {
  /**
   * Teacher Studio shows `zone.note`; students only ever see "Vùng N" because
   * the note spells out the expected answer.
   */
  showZoneNotes?: boolean;
}

/** One review row per scorable zone; examples and distractors are skipped. */
export function buildColorReview(
  question: ImageColorDropQuestion,
  answer: UserAnswer | undefined,
  options: ColorReviewOptions = {},
): QuestionReview[] {
  const given = isColorDropAnswer(answer) ? answer : {};
  return scorableColorZones(question).map((zone, index) => {
    const note = options.showZoneNotes ? zone.note?.trim() : "";
    const zoneName = note || `Vùng ${index + 1}`;
    const zoneGiven = given[zone.id];
    const givenText = describeGiven(question, zoneGiven);
    const correct = isZoneCorrect(zone, zoneGiven);
    return {
      id: `${question.id}:${zone.id}`,
      number: question.number + index,
      isCorrect: correct,
      status:
        givenText === NOT_ANSWERED
          ? "unanswered"
          : correct
            ? "correct"
            : "incorrect",
      userAnswer: `${zoneName}: ${givenText}`,
      correctAnswer: `${zoneName}: ${describeAccepted(question, zone)}`,
    };
  });
}
