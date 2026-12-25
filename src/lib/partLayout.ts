import {
  isImageQuestion,
  normalizeShortText,
  questionPointCount,
} from "@/lib/imageScoring";
import { scrambleTiles } from "@/lib/questionText";
import type {
  ExamPart,
  ImageSize,
  KnownOptionStyle,
  McqQuestion,
  OptionStyle,
  Question,
  SectionLayout,
} from "@/types/exam";

/** A question with its part-local number, as the Cambridge audio announces it. */
export interface NumberedQuestion {
  question: Question;
  ordinal: number;
}

/** Book picture attached to a single answer row (section pictures stay left). */
export interface RowMedia {
  path?: string;
  size?: ImageSize;
  zoomable?: boolean;
  /** True when the row's page is already drawn beside it, so it has no thumb. */
  sharedPage?: boolean;
}

/**
 * Part-local numbering: a multi-point image task spans several numbers, so the
 * next question continues where the previous one ended.
 */
export function numberQuestions(questions: Question[]): NumberedQuestion[] {
  return questions.reduce<NumberedQuestion[]>((acc, question) => {
    const previous = acc[acc.length - 1];
    const ordinal = previous
      ? previous.ordinal + questionPointCount(previous.question)
      : 1;
    return [...acc, { question, ordinal }];
  }, []);
}

/** Picture of one row; the section picture is never repeated per question. */
export function rowMedia(question: Question): RowMedia {
  return {
    path: question.imagePath,
    size: question.imageSize,
    zoomable: question.zoomable ?? true,
  };
}

/** One scene of a `paired_scenes` section: a picture plus its questions. */
export interface SceneGroup {
  key: string;
  imagePath?: string;
  size?: ImageSize;
  zoomable?: boolean;
  items: NumberedQuestion[];
}

const CHOICE_STYLES: KnownOptionStyle[] = [
  "abc_horizontal",
  "tick_cross_right",
  "yes_no_toggle",
];
const GAP_STYLES: KnownOptionStyle[] = ["unscramble_side", "inline_cloze"];
const KNOWN_STYLES = new Set<string>([...CHOICE_STYLES, ...GAP_STYLES]);

/** True when the style is one of the built-in styles above. */
function isKnownStyle(style: string): style is KnownOptionStyle {
  return KNOWN_STYLES.has(style);
}

function supportsStyle(style: KnownOptionStyle, question: Question): boolean {
  if (question.type === "mcq" || question.type === "true_false") {
    return CHOICE_STYLES.includes(style);
  }
  if (question.type === "fill_blank") return GAP_STYLES.includes(style);
  return false;
}

function optionTexts(question: McqQuestion): [string, string] | null {
  if (question.options.length !== 2) return null;
  return [
    normalizeShortText(question.options[0].text || question.options[0].id),
    normalizeShortText(question.options[1].text || question.options[1].id),
  ];
}

function isTickCross(question: McqQuestion): boolean {
  const pair = optionTexts(question);
  if (!pair) return false;
  return (
    (pair[0] === "✓" || pair[0] === "✔" || pair[0] === "tick") &&
    (pair[1] === "✗" || pair[1] === "✘" || pair[1] === "cross")
  );
}

function isYesNo(question: McqQuestion): boolean {
  const pair = optionTexts(question);
  return pair !== null && pair[0] === "yes" && pair[1] === "no";
}

function isPictureStrip(question: McqQuestion): boolean {
  return question.options.length === 3 && Boolean(question.imagePath);
}

function inferredStyle(question: Question): KnownOptionStyle | undefined {
  if (question.type === "true_false") return "yes_no_toggle";
  if (question.type === "fill_blank") {
    return scrambleTiles(question.prompt) ? "unscramble_side" : undefined;
  }
  if (question.type !== "mcq") return undefined;
  if (isTickCross(question)) return "tick_cross_right";
  if (isYesNo(question)) return "yes_no_toggle";
  if (isPictureStrip(question)) return "abc_horizontal";
  return undefined;
}

/**
 * Answer-choice style of a question. The question's own style always wins; a
 * section style applies when it is custom (registered by a row widget) or fits
 * the question type, otherwise the book default for its data is used.
 */
export function resolveOptionStyle(
  question: Question,
  part: ExamPart,
): OptionStyle | undefined {
  const own = question.optionStyle;
  if (typeof own === "string" && own.length > 0) return own;

  const section = part.optionStyle;
  if (typeof section === "string" && section.length > 0) {
    if (!isKnownStyle(section)) return section;
    if (supportsStyle(section, question)) return section;
  }

  return inferredStyle(question);
}

/** Groups numbered questions in first-appearance order by scene id / picture. */
export function groupScenes(items: NumberedQuestion[]): SceneGroup[] {
  const groups = new Map<string, SceneGroup>();
  for (const item of items) {
    const { question } = item;
    const key =
      question.sceneGroupId ?? question.imagePath ?? `scene-${item.ordinal}`;
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(item);
      continue;
    }
    groups.set(key, {
      key,
      imagePath: question.imagePath,
      size: question.imageSize,
      zoomable: question.zoomable,
      items: [item],
    });
  }
  return [...groups.values()];
}

/** Only written questions can share their page with a scene picture. */
function supportsScenes(question: Question): boolean {
  return question.type === "fill_blank" || Boolean(question.sceneGroupId);
}

/**
 * Layout of a section. Declared layouts win; otherwise the data decides so
 * existing exams render book-first without any JSON edits.
 */
export function resolvePartLayout(part: ExamPart): SectionLayout {
  if (part.layout) return part.layout;
  if (part.questions.some(isImageQuestion)) return "interactive_canvas";
  if (!part.questions.every(supportsScenes)) {
    return part.imagePath ? "split_media_left" : "question_list";
  }
  const scenes = groupScenes(numberQuestions(part.questions));
  if (scenes.length > 1 && scenes.every((scene) => Boolean(scene.imagePath))) {
    return "paired_scenes";
  }
  return part.imagePath ? "split_media_left" : "question_list";
}

/**
 * Layouts that show a book page next to the answer sheet. Built-in book-first
 * layouts answer on their own; a custom layout opts in with
 * `part.ui.bookFirst = true`.
 */
export function isBookFirstLayout(
  layout: SectionLayout,
  part?: ExamPart,
): boolean {
  if (layout === "split_media_left" || layout === "paired_scenes") return true;
  return part?.ui?.bookFirst === true;
}
