import { clampPercent, clampRect, type PercentRect } from "@/lib/coords";
import { isImageQuestion } from "@/lib/imageScoring";
import type {
  ColorPaletteEntry,
  ColorZoneKind,
  ExamData,
  ImageColorDropQuestion,
  ImageColorZone,
  ImagePinMatchingQuestion,
} from "@/types/exam";

export type ImageQuestion = ImagePinMatchingQuestion | ImageColorDropQuestion;

export interface ImageQuestionEntry {
  /** `partIndex:questionIndex` inside `exam.parts`. */
  key: string;
  question: ImageQuestion;
  label: string;
}

export const DEFAULT_ZONE_W = 12;
export const DEFAULT_ZONE_H = 10;

/** Human name of a pin target, used in Studio panels. */
export function targetName(note: string | undefined, index: number): string {
  return note?.trim() || `Vị trí ${String.fromCharCode(65 + (index % 26))}`;
}

/** Lists every image-based question of the exam with its location key. */
export function collectImageQuestions(exam: ExamData): ImageQuestionEntry[] {
  const entries: ImageQuestionEntry[] = [];
  exam.parts.forEach((part, partIndex) => {
    part.questions.forEach((question, questionIndex) => {
      if (!isImageQuestion(question)) return;
      const kind = question.type === "image_pin_matching" ? "ghép tên" : "tô màu";
      entries.push({
        key: `${partIndex}:${questionIndex}`,
        question,
        label: `${part.title} · Câu ${question.number} (${kind})`,
      });
    });
  });
  return entries;
}

/** Immutably replaces one image question addressed by its location key. */
export function updateImageQuestion(
  exam: ExamData,
  key: string,
  updater: (question: ImageQuestion) => ImageQuestion,
): ExamData {
  const [partRaw, questionRaw] = key.split(":");
  const partIndex = Number(partRaw);
  const questionIndex = Number(questionRaw);

  return {
    ...exam,
    parts: exam.parts.map((part, pIndex) => {
      if (pIndex !== partIndex) return part;
      return {
        ...part,
        questions: part.questions.map((question, qIndex) => {
          if (qIndex !== questionIndex || !isImageQuestion(question)) {
            return question;
          }
          return updater(question);
        }),
      };
    }),
  };
}

/** Smallest unused id for a prefix, e.g. `tgt-3` or `zone-2`. */
export function nextMarkerId(prefix: string, existing: { id: string }[]): string {
  const used = new Set(existing.map((item) => item.id));
  let index = 1;
  while (used.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}

export function addPinAt(
  question: ImagePinMatchingQuestion,
  x: number,
  y: number,
): ImagePinMatchingQuestion {
  const id = nextMarkerId("tgt", question.targets);
  return {
    ...question,
    targets: [
      ...question.targets,
      { id, x: clampPercent(x), y: clampPercent(y) },
    ],
  };
}

export function movePin(
  question: ImagePinMatchingQuestion,
  targetId: string,
  x: number,
  y: number,
): ImagePinMatchingQuestion {
  return {
    ...question,
    targets: question.targets.map((target) =>
      target.id === targetId
        ? { ...target, x: clampPercent(x), y: clampPercent(y) }
        : target,
    ),
  };
}

export function replacePin(
  question: ImagePinMatchingQuestion,
  targetId: string,
  patch: Partial<{ x: number; y: number; note: string | undefined }>,
): ImagePinMatchingQuestion {
  return {
    ...question,
    targets: question.targets.map((target) =>
      target.id === targetId ? { ...target, ...patch } : target,
    ),
  };
}

export function removePin(
  question: ImagePinMatchingQuestion,
  targetId: string,
): ImagePinMatchingQuestion {
  const answers: Record<string, string> = {};
  for (const [labelId, mapped] of Object.entries(question.answers)) {
    if (mapped !== targetId) answers[labelId] = mapped;
  }
  return {
    ...question,
    targets: question.targets.filter((target) => target.id !== targetId),
    answers,
  };
}

export function addZoneAt(
  question: ImageColorDropQuestion,
  x: number,
  y: number,
  kind: ColorZoneKind = "color",
): ImageColorDropQuestion {
  const id = nextMarkerId("zone", question.zones);
  const rect = clampRect({
    x: x - DEFAULT_ZONE_W / 2,
    y: y - DEFAULT_ZONE_H / 2,
    w: DEFAULT_ZONE_W,
    h: DEFAULT_ZONE_H,
  });
  return {
    ...question,
    zones: [...question.zones, { id, ...rect, kind }],
  };
}

export function updateZoneRect(
  question: ImageColorDropQuestion,
  zoneId: string,
  rect: PercentRect,
): ImageColorDropQuestion {
  const next = clampRect(rect);
  return {
    ...question,
    zones: question.zones.map((zone) =>
      zone.id === zoneId ? { ...zone, ...next } : zone,
    ),
  };
}

export function replaceZone(
  question: ImageColorDropQuestion,
  zone: ImageColorZone,
): ImageColorDropQuestion {
  return {
    ...question,
    zones: question.zones.map((item) => (item.id === zone.id ? zone : item)),
  };
}

export function removeZone(
  question: ImageColorDropQuestion,
  zoneId: string,
): ImageColorDropQuestion {
  return {
    ...question,
    zones: question.zones.filter((zone) => zone.id !== zoneId),
  };
}

/** Appends a palette colour; returns the question unchanged if the id exists. */
export function addPaletteEntry(
  question: ImageColorDropQuestion,
  entry: ColorPaletteEntry,
): ImageColorDropQuestion {
  if (question.palette.some((item) => item.id === entry.id)) return question;
  return { ...question, palette: [...question.palette, entry] };
}

/** Removes a palette colour and every zone reference to it. */
export function removePaletteEntry(
  question: ImageColorDropQuestion,
  entryId: string,
): ImageColorDropQuestion {
  return {
    ...question,
    palette: question.palette.filter((entry) => entry.id !== entryId),
    zones: question.zones.map((zone) => ({
      ...zone,
      acceptedColors: zone.acceptedColors?.filter((id) => id !== entryId),
      exampleColor:
        zone.exampleColor === entryId ? undefined : zone.exampleColor,
    })),
  };
}
