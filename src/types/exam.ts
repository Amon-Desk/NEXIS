/** Supported exam levels, from Cambridge Young Learners up to IELTS. */
export type LevelId =
  | "starters"
  | "movers"
  | "flyers"
  | "ket"
  | "pet"
  | "ielts";

export interface CatalogItem {
  id: string;
  level: LevelId;
  title: string;
  durationMin: number;
  questionCount: number;
  hasAudio: boolean;
  tags?: string[];
}

interface QuestionBase {
  id: string;
  number: number;
  prompt: string;
  imagePath?: string;
  /** Defaults to 1 when omitted. */
  points?: number;
}

export interface McqQuestion extends QuestionBase {
  type: "mcq";
  options: { id: string; text: string; imagePath?: string }[];
  /** Id of the correct option. */
  answer: string;
}

export interface FillBlankQuestion extends QuestionBase {
  type: "fill_blank";
  acceptedAnswers: string[];
}

export interface TrueFalseQuestion extends QuestionBase {
  type: "true_false";
  /** Labels for the two choices, defaults to ["True", "False"]. */
  labels?: [string, string];
  answer: "true" | "false";
}

export interface MatchingQuestion extends QuestionBase {
  type: "matching";
  leftItems: { id: string; text: string }[];
  rightItems: { id: string; text: string }[];
  /** Map of left item id -> correct right item id. */
  answers: Record<string, string>;
}

/** One name chip of a listen-and-draw-lines picture task. */
export interface ImagePinLabel {
  id: string;
  text: string;
  /** Example names are pre-placed on the picture and locked. */
  isExample?: boolean;
}

export interface ImagePinTarget {
  id: string;
  /** Center of the pin in percent of image width/height (0-100, origin top-left). */
  x: number;
  y: number;
  /** Optional description shown in review instead of "Vị trí B". */
  note?: string;
}

/**
 * YLE Listening Part 1: `labels` include the example and any unused
 * distractors. `answers` maps tested (and example) label ids -> target ids;
 * labels omitted from `answers` are distractors and never scored.
 */
export interface ImagePinMatchingQuestion extends QuestionBase {
  type: "image_pin_matching";
  labels: ImagePinLabel[];
  targets: ImagePinTarget[];
  answers: Record<string, string>;
}

export interface ColorPaletteEntry {
  id: string;
  label: string;
  /** "#rrggbb" hex colour. */
  hex: string;
}

/** "color" = drop a colour, "text" = type a word, "both" = colour and word. */
export type ColorZoneKind = "color" | "text" | "both";

export interface ImageColorZone {
  id: string;
  /** Top-left corner in percent of image width/height (0-100, origin top-left). */
  x: number;
  y: number;
  /** Size in percent; must satisfy x + w <= 100 and y + h <= 100. */
  w: number;
  h: number;
  kind: ColorZoneKind;
  /** Palette ids accepted for "color"/"both" zones (ignored for distractors). */
  acceptedColors?: string[];
  /** Accepted words for "text"/"both" zones (ignored for distractors). */
  acceptedTexts?: string[];
  isExample?: boolean;
  exampleColor?: string;
  exampleText?: string;
  /** Decoy object that must stay untouched; never scored. */
  isDistractor?: boolean;
  note?: string;
}

/** YLE Listening Part 4/5: listen, colour and write. */
export interface ImageColorDropQuestion extends QuestionBase {
  type: "image_color_drop";
  palette: ColorPaletteEntry[];
  zones: ImageColorZone[];
}

export type Question =
  | McqQuestion
  | FillBlankQuestion
  | TrueFalseQuestion
  | MatchingQuestion
  | ImagePinMatchingQuestion
  | ImageColorDropQuestion;

export interface ExamPart {
  id: string;
  title: string;
  instruction: string;
  audioPath?: string;
  audioStartSec?: number;
  passage?: string;
  imagePath?: string;
  questions: Question[];
}

export interface ExamData {
  id: string;
  level: LevelId;
  title: string;
  durationMin: number;
  audioPath?: string;
  parts: ExamPart[];
}

/** One colour-drop zone answer: a palette colour id and/or typed text. */
export interface ColorZoneAnswer {
  color?: string;
  text?: string;
}

/** Keyed by zone id; only non-example zones are stored. */
export type ColorDropAnswer = Record<string, ColorZoneAnswer>;

/**
 * Answer for a single question; keyed by question id inside `UserAnswersMap`.
 * Pin matching uses `Record<string, string>` (labelId -> targetId); colour
 * drop uses `ColorDropAnswer` (zoneId -> { color, text }).
 */
export type UserAnswer = string | Record<string, string> | ColorDropAnswer;

export type UserAnswersMap = Record<string, UserAnswer>;

/** `mock` is a local practice test; `official` submits to a verified teacher. */
export type ExamMode = "mock" | "official";

/** Teacher target verified through `POST /api/student/verify`. */
export interface ExamTarget {
  teacherId: string;
  teacherName: string;
  reportCode: string;
}

/** Draft auto-saved to localStorage while the exam is in progress. */
export interface ExamDraft {
  studentName: string;
  className: string;
  teacherName: string;
  mode: ExamMode;
  /** Present only in `official` mode. */
  target: ExamTarget | null;
  answers: UserAnswersMap;
  remainingSec: number;
  currentPartIndex: number;
}

export interface SubmitPayload {
  timestamp: string;
  teacherName: string;
  studentName: string;
  className: string;
  examId: string;
  examTitle: string;
  score: number;
  total: number;
  durationSec: number;
  wrongQuestions: string;
}
