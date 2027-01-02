import { MANUAL_GRADING_RE } from "@/lib/grading";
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
 * Canonical question numbering matching the printed Cambridge paper:
 * - Respects each question's positive `question.number` (e.g. 21–25 for KET
 *   Listening Part 5, 1–5 for YLE parts).
 * - Falls back to sequential counting (advancing by `questionPointCount` for
 *   multi-point image tasks) only when `question.number` is missing/invalid.
 */
export function numberQuestions(questions: Question[]): NumberedQuestion[] {
  return questions.reduce<NumberedQuestion[]>((acc, question) => {
    const previous = acc[acc.length - 1];
    const fallback = previous
      ? previous.ordinal + questionPointCount(previous.question)
      : 1;
    const ordinal =
      typeof question.number === "number" &&
      Number.isFinite(question.number) &&
      question.number > 0
        ? Math.floor(question.number)
        : fallback;
    return [...acc, { question, ordinal }];
  }, []);
}

export interface PartSkillGroup {
  id: string;
  label: string;
}

/** Classifies an exam part into its Cambridge paper skill section. */
export function resolvePartSkillGroup(
  part: Pick<ExamPart, "id" | "title">,
): PartSkillGroup {
  const id = (part.id || "").toLowerCase();
  const title = (part.title || "").toLowerCase();
  if (id.startsWith("rw-") || /reading\s*(?:&|and)\s*writing/.test(title)) {
    return { id: "rw", label: "Reading & Writing" };
  }
  if (id.startsWith("r-") || /^reading\b/.test(title)) {
    return { id: "reading", label: "Reading" };
  }
  if (id.startsWith("w-") || /^writing\b/.test(title)) {
    return { id: "writing", label: "Writing" };
  }
  if (id.startsWith("l-") || /^listening\b/.test(title)) {
    return { id: "listening", label: "Listening" };
  }
  if (id.startsWith("s-") || /^speaking\b/.test(title)) {
    return { id: "speaking", label: "Speaking" };
  }
  return { id: "general", label: "Questions" };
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
const GAP_STYLES: KnownOptionStyle[] = [
  "unscramble_side",
  "inline_cloze",
  "long_form_writing",
];
const KNOWN_STYLES = new Set<string>([...CHOICE_STYLES, ...GAP_STYLES]);

const WRITING_PROMPT_RE =
  /\b(?:writing\s+task|write\s+(?:at\s+least\s+\d+\s+words|an?\s+(?:email|essay|letter|story|article|report|review)|the\s+story|about\s+\d+\s+words)|\d+\s+words\s+or\s+more)\b/i;

/**
 * True when a `fill_blank` question is a long-form Writing task (IELTS Writing
 * Task 1/2, KET email/story, Flyers story, or any manual-grading essay).
 * Long-form writing tasks must use a multiline `<textarea enterKeyHint="enter">`
 * instead of a single-line short-answer input with Next-field Enter navigation.
 */
export function isLongFormWritingQuestion(
  question: Question,
  part?: ExamPart,
): boolean {
  if (question.type !== "fill_blank") return false;
  if (
    question.optionStyle === "long_form_writing" ||
    part?.optionStyle === "long_form_writing" ||
    question.ui?.multiline === true ||
    part?.ui?.multiline === true
  ) {
    return true;
  }
  if (
    question.acceptedAnswers.some((accepted) =>
      MANUAL_GRADING_RE.test(accepted),
    )
  ) {
    return true;
  }
  if (WRITING_PROMPT_RE.test(question.prompt)) {
    return true;
  }
  if (
    part &&
    (/^w-/i.test(part.id) || /\bwriting\b/i.test(part.title)) &&
    WRITING_PROMPT_RE.test(part.instruction)
  ) {
    return true;
  }
  return false;
}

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

function inferredStyle(
  question: Question,
  part?: ExamPart,
): KnownOptionStyle | undefined {
  if (question.type === "true_false") return "yes_no_toggle";
  if (question.type === "fill_blank") {
    if (isLongFormWritingQuestion(question, part)) return "long_form_writing";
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

  return inferredStyle(question, part);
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
 * True when the section renders a single-scene interactive visual task
 * (`image_pin_matching`, `image_color_drop`) that should fit completely inside
 * the remaining viewport height on desktop rather than scrolling vertically.
 */
export function isViewportFittedVisualLayout(
  layout: SectionLayout,
  part?: ExamPart,
): boolean {
  if (layout === "interactive_canvas") return true;
  return Boolean(part?.questions.some(isImageQuestion));
}

/**
 * True when the section renders a persistent two-pane layout (left/right on
 * desktop & landscape, upper/lower on mobile portrait) with independent pane
 * scrolling and no competing document-level scrollbar.
 */
export function isDualPaneLayout(
  layout: SectionLayout,
  part?: ExamPart,
): boolean {
  if (!part) return layout === "split_media_left";
  if (layout === "split_media_left") {
    return (
      Boolean(part.imagePath) ||
      Boolean(part.imagePaths && part.imagePaths.length > 0)
    );
  }
  if (layout === "question_list") {
    const hasPassage = Boolean(part.passage && part.passage.trim().length > 0);
    const hasImageQuestions = part.questions.some(isImageQuestion);
    return hasPassage && !hasImageQuestions;
  }
  return false;
}

/**
 * Clamps a dual-pane split percentage while enforcing minimum pixel dimensions
 * on both panes so neither pane can accidentally collapse on desktop or mobile.
 */
export function clampSplitRatio(
  rawPct: number,
  containerPx: number,
  minPrimaryPx: number,
  minSecondaryPx: number,
  minPct = 22,
  maxPct = 78,
): number {
  if (!Number.isFinite(rawPct)) return 50;
  if (containerPx <= 0) {
    return Math.min(maxPct, Math.max(minPct, rawPct));
  }
  const minFromPx = (minPrimaryPx / containerPx) * 100;
  const maxFromPx = 100 - (minSecondaryPx / containerPx) * 100;
  if (minFromPx >= maxFromPx) {
    return 50;
  }
  const lower = Math.max(minPct, minFromPx);
  const upper = Math.min(maxPct, maxFromPx);
  return Math.min(upper, Math.max(lower, rawPct));
}

/**
 * Compact skill-aware label for the exam Part tab bar so students and teachers
 * immediately see which skill each Part belongs to (e.g. "R&W P6", "L P1",
 * "W T1") instead of ambiguous sequential numbers like "Part 6".
 * School exams fall back to the localized sequential label ("Part 1", ...).
 */
export function formatPartTabLabel(
  part: Pick<ExamPart, "id" | "title">,
  fallbackLabel: string,
): string {
  const id = (part.id ?? "").trim().toLowerCase();

  const rwMatch = id.match(/^rw-p(\d+)$/);
  if (rwMatch) return `R&W P${rwMatch[1]}`;

  const lMatch = id.match(/^l-p(\d+)$/);
  if (lMatch) return `L P${lMatch[1]}`;

  const rMatch = id.match(/^r-p(\d+)$/);
  if (rMatch) return `R P${rMatch[1]}`;

  const wTaskMatch = id.match(/^w-t(\d+)$/);
  if (wTaskMatch) return `W T${wTaskMatch[1]}`;

  const wPartMatch = id.match(/^w-p(\d+)$/);
  if (wPartMatch) return `W P${wPartMatch[1]}`;

  // Fallback by canonical title when custom IDs are used
  const title = (part.title ?? "").trim();
  const titleRw = title.match(/^reading\s*(?:&|and)\s*writing\s*[-–:]\s*part\s*(\d+)/i);
  if (titleRw) return `R&W P${titleRw[1]}`;

  const titleL = title.match(/^listening\s*[-–:]\s*part\s*(\d+)/i);
  if (titleL) return `L P${titleL[1]}`;

  const titleR = title.match(/^reading\s*[-–:]\s*(?:part|passage)\s*(\d+)/i);
  if (titleR) return `R P${titleR[1]}`;

  const titleW = title.match(/^writing\s*[-–:]\s*(task|part)\s*(\d+)/i);
  if (titleW) {
    return `W ${titleW[1].toLowerCase() === "task" ? "T" : "P"}${titleW[2]}`;
  }

  return fallbackLabel;
}

/**
 * Layouts that show a book page or passage next to the answer sheet. Built-in
 * book-first layouts answer on their own; a custom layout opts in with
 * `part.ui.bookFirst = true`.
 */
export function isBookFirstLayout(
  layout: SectionLayout,
  part?: ExamPart,
): boolean {
  if (layout === "split_media_left" || layout === "paired_scenes") return true;
  if (isDualPaneLayout(layout, part)) return true;
  return part?.ui?.bookFirst === true;
}
