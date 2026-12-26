import type {
  ColorDropAnswer,
  ColorZoneAnswer,
  ImageColorDropQuestion,
  ImageColorZone,
  ImagePinLabel,
  ImagePinMatchingQuestion,
  Question,
  UserAnswer,
} from "@/types/exam";

const PIN_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Question types rendered with an interactive coordinate overlay. */
export function isImageQuestion(
  question: Question,
): question is ImagePinMatchingQuestion | ImageColorDropQuestion {
  return (
    question.type === "image_pin_matching" ||
    question.type === "image_color_drop"
  );
}

/** Letter shown inside a target pin (A, B, C...). */
export function targetLetter(index: number): string {
  return PIN_LETTERS[index] ?? `#${index + 1}`;
}

/** Normalizes short text answers: trim, lowercase, collapse inner whitespace. */
export function normalizeShortText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Narrows an answer to a `labelId -> targetId` map (all values strings). */
export function isPinAnswerMap(
  value: UserAnswer | undefined,
): value is Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every((entry) => typeof entry === "string");
}

/** Narrows an answer to a `zoneId -> { color, text }` map. */
export function isColorDropAnswer(
  value: UserAnswer | undefined,
): value is ColorDropAnswer {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every(
    (entry) =>
      typeof entry === "object" && entry !== null && !Array.isArray(entry),
  );
}

/** Non-example labels that earn a point (omitted labels are distractors). */
export function scorablePinLabels(
  question: ImagePinMatchingQuestion,
): ImagePinLabel[] {
  return question.labels.filter(
    (label) =>
      !label.isExample &&
      Object.prototype.hasOwnProperty.call(question.answers, label.id),
  );
}

/** Zones that earn a point: neither example nor distractor. */
export function scorableColorZones(
  question: ImageColorDropQuestion,
): ImageColorZone[] {
  return question.zones.filter((zone) => !zone.isExample && !zone.isDistractor);
}

/** Points a question is worth; image questions score one point per item. */
export function questionPointCount(question: Question): number {
  if (question.type === "image_pin_matching") {
    const scorable = scorablePinLabels(question).length;
    if (scorable > 0) return scorable;
    return typeof question.points === "number" && question.points > 0
      ? question.points
      : 0;
  }
  if (question.type === "image_color_drop") {
    const scorable = scorableColorZones(question).length;
    if (
      typeof question.points === "number" &&
      question.points > 0 &&
      question.zones.every(
        (z) =>
          z.acceptedColors === undefined &&
          z.acceptedTexts === undefined &&
          z.isDistractor === undefined,
      )
    ) {
      return question.points;
    }
    return scorable;
  }
  return question.points ?? 1;
}

/**
 * Part-local number label: `1` for a single point, `1–5` for a multi-point
 * image task, matching the numbers announced by the Cambridge audio.
 */
export function formatLocalNumber(ordinal: number, points: number): string {
  if (points <= 1) return `${ordinal}`;
  return `${ordinal}–${ordinal + points - 1}`;
}

/** True when a zone answer carries a colour or non-blank text. */
export function isZoneFilled(answer: ColorZoneAnswer | undefined): boolean {
  if (!answer) return false;
  return Boolean(answer.color) || normalizeShortText(answer.text ?? "").length > 0;
}

/** Non-example labels the student placed, distractors included. */
export function placedNonExampleLabels(
  question: ImagePinMatchingQuestion,
  answer: UserAnswer | undefined,
): number {
  if (!isPinAnswerMap(answer)) return 0;
  return question.labels.filter(
    (label) =>
      !label.isExample &&
      typeof answer[label.id] === "string" &&
      answer[label.id].length > 0,
  ).length;
}

/** Non-example zones the student filled, distractors included. */
export function filledNonExampleZones(
  question: ImageColorDropQuestion,
  answer: UserAnswer | undefined,
): number {
  if (!isColorDropAnswer(answer)) return 0;
  return question.zones.filter(
    (zone) => !zone.isExample && isZoneFilled(answer[zone.id]),
  ).length;
}

function matchesColor(
  colorAnswer: string | undefined,
  accepted: string[] | undefined,
): boolean {
  return (
    typeof colorAnswer === "string" &&
    colorAnswer.length > 0 &&
    (accepted ?? []).includes(colorAnswer)
  );
}

function matchesText(
  textAnswer: string | undefined,
  accepted: string[] | undefined,
): boolean {
  const given = normalizeShortText(textAnswer ?? "");
  if (!given) return false;
  return (accepted ?? []).some(
    (entry) =>
      normalizeShortText(entry).length > 0 &&
      normalizeShortText(entry) === given,
  );
}

/** Checks one zone answer against its accepted colours/texts by `kind`. */
export function isZoneCorrect(
  zone: ImageColorZone,
  answer: ColorZoneAnswer | undefined,
): boolean {
  if (zone.kind === "color") {
    return matchesColor(answer?.color, zone.acceptedColors);
  }
  if (zone.kind === "text") {
    return matchesText(answer?.text, zone.acceptedTexts);
  }
  return (
    matchesColor(answer?.color, zone.acceptedColors) &&
    matchesText(answer?.text, zone.acceptedTexts)
  );
}

export interface ImageScore {
  earned: number;
  total: number;
  /** Zero-based positions of wrong items inside the scorable list. */
  wrongIndexes: number[];
}

/** Per-item scoring for the two image types (examples and distractors ignored). */
export function scoreImageQuestion(
  question: ImagePinMatchingQuestion | ImageColorDropQuestion,
  answer: UserAnswer | undefined,
): ImageScore {
  if (question.type === "image_pin_matching") {
    const labels = scorablePinLabels(question);
    const given = isPinAnswerMap(answer) ? answer : {};
    const wrongIndexes: number[] = [];
    labels.forEach((label, index) => {
      const expected = question.answers[label.id];
      if (!expected || given[label.id] !== expected) wrongIndexes.push(index);
    });
    return {
      earned: labels.length - wrongIndexes.length,
      total: labels.length,
      wrongIndexes,
    };
  }

  const zones = scorableColorZones(question);
  const given = isColorDropAnswer(answer) ? answer : {};
  const wrongIndexes: number[] = [];
  zones.forEach((zone, index) => {
    if (!isZoneCorrect(zone, given[zone.id])) wrongIndexes.push(index);
  });
  return {
    earned: zones.length - wrongIndexes.length,
    total: zones.length,
    wrongIndexes,
  };
}
