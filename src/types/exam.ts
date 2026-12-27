/** Supported exam categories across Hub and Studio. */
export type ExamCategory = "certificate" | "school";

/** Supported Cambridge & IELTS certificate levels. */
export type CertificateLevelId =
  | "starters"
  | "movers"
  | "flyers"
  | "ket"
  | "pet"
  | "ielts";

/** Supported exam storage/route levels (6 certificates + school). */
export type LevelId = CertificateLevelId | "school";

/** School grade 1–12. */
export type SchoolGrade = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** School semester 1 (HK1) or 2 (HK2). */
export type SchoolSemester = 1 | 2;

export interface CatalogItem {
  id: string;
  level: LevelId;
  /** Exam category; omitted on legacy items and defaults to "certificate". */
  category?: ExamCategory;
  /** School grade (1–12), present when category === "school". */
  grade?: SchoolGrade;
  /** School semester (1–2), present when category === "school". */
  semester?: SchoolSemester;
  title: string;
  durationMin: number;
  questionCount: number;
  hasAudio: boolean;
  tags?: string[];
}

/** Crop rectangle in percent of the original image (0-100, origin top-left). */
export interface ImageCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Natural pixel size of the original image; lets layouts reserve space. */
export interface ImageSize {
  width: number;
  height: number;
}

/** Built-in responsive layouts used to render one exam section (part). */
export type KnownSectionLayout =
  | "interactive_canvas"
  | "split_media_left"
  | "question_list"
  | "paired_scenes";

/**
 * Responsive layout of an exam section. Known layouts keep autocomplete; any
 * custom layout key registered in the Part Layout Registry is accepted too.
 */
export type SectionLayout = KnownSectionLayout | (string & {});

/** Built-in visual styles of a question's answer choices. */
export type KnownOptionStyle =
  | "abc_horizontal"
  | "tick_cross_right"
  | "yes_no_toggle"
  | "unscramble_side"
  | "inline_cloze"
  | "long_form_writing";

/**
 * Visual style of a question's answer choices. Known styles keep autocomplete;
 * any custom style key registered by a row widget is accepted too.
 */
export type OptionStyle = KnownOptionStyle | (string & {});

interface QuestionBase {
  id: string;
  number: number;
  prompt: string;
  imagePath?: string;
  /** Crop of `imagePath`; coordinates stay relative to the original image. */
  imageCrop?: ImageCrop;
  imageSize?: ImageSize;
  /** Overrides the section `optionStyle` for this question. */
  optionStyle?: OptionStyle;
  /** Scene id shared by questions rendered together ("paired_scenes" layout). */
  sceneGroupId?: string;
  zoomable?: boolean;
  /** Defaults to 1 when omitted. */
  points?: number;
  /** Optional validated explanation shown only in post-submit Practice review or Wrong Answer Review. */
  explanation?: string;
  /** Optional custom config read by row widgets; wins over `part.ui` keys. */
  ui?: Record<string, unknown>;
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
  /** Optional multi-page reference assets (e.g. two-page book spread). */
  imagePaths?: string[];
  /** Crop of `imagePath`; inherited by questions without their own crop. */
  imageCrop?: ImageCrop;
  imageSize?: ImageSize;
  /** Responsive layout for this section; defaults to a plain question list. */
  layout?: SectionLayout;
  /** Default answer-choice style for the section's questions. */
  optionStyle?: OptionStyle;
  showHintText?: boolean;
  zoomable?: boolean;
  /** Optional part-level custom config; `question.ui` wins on key conflicts. */
  ui?: Record<string, unknown>;
  questions: Question[];
}

export interface ExamData {
  id: string;
  level: LevelId;
  /** Exam category; omitted on legacy exams and defaults to "certificate". */
  category?: ExamCategory;
  /** School grade (1–12), present when category === "school". */
  grade?: SchoolGrade;
  /** School semester (1–2), present when category === "school". */
  semester?: SchoolSemester;
  title: string;
  durationMin: number;
  audioPath?: string;
  /** Canonical schema version written by the Exam Compiler. */
  schemaVersion?: number;
  /** Golden Template id used to compile/validate this exam (e.g. "movers-2018"). */
  templateId?: string;
  /** Publication lifecycle status; defaults to "published" for legacy files. */
  status?: "draft" | "published";
  /** Warning finding keys explicitly acknowledged by an administrator. */
  acknowledgedWarnings?: string[];
  /** Optional exam-level custom config, e.g. `theme` or `chrome`. */
  ui?: Record<string, unknown>;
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
 * drop uses `ColorDropAnswer` (zoneId -> { color, text }); custom drag-and-drop
 * widgets may store a `string[]` (e.g. ordered item ids).
 */
export type UserAnswer =
  | string
  | string[]
  | Record<string, string>
  | ColorDropAnswer;

export type UserAnswersMap = Record<string, UserAnswer>;

/** `mock` is a local practice test; `official` submits to a verified teacher. */
export type ExamMode = "mock" | "official";

/** Teacher target verified through `POST /api/student/verify`. */
export interface ExamTarget {
  teacherId: string;
  teacherName: string;
  reportCode: string;
  /** Opaque signed session token preserving teacher identity during the exam. */
  token?: string;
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
  /** Absolute wall-clock deadline (epoch ms) so official exam time cannot freeze on refresh. */
  deadlineMs?: number;
  /** Original attempt start timestamp (epoch ms) so resumed durationSec remains accurate. */
  startedAtMs?: number;
  currentPartIndex: number;
  /** Question ids flagged by the student during the attempt; never affects grading. */
  flaggedQuestionIds?: string[];
  /** Independent exam composition mode (`fixed` or `generated`); defaults to `fixed`. */
  compositionMode?: "fixed" | "generated";
  /** Immutable resolved ExamData snapshot when resuming a generated exam session. */
  generatedExam?: ExamData;
  /** Signed ranked session token binding a teacher-associated Exam Simulation to its persisted instance. */
  rankedSessionToken?: string;
  /** Signed session token binding an anonymous Exam Simulation to its persisted instance. */
  anonymousSimulationToken?: string;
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
  /** Optional target worksheet/tab name configured by the teacher. */
  sheetName?: string;
  /** Optional stable submission identifier for idempotent Google Sheets sync. */
  clientSubmissionId?: string;
  /** Optional grading lifecycle status for finalized / manual grading sync. */
  gradingStatus?: "finalized" | "pending_manual";
  /** Optional separate manual/writing score summary (e.g. IELTS Writing). */
  manualScore?: number | null;
  /** Optional separate manual/writing total points when applicable. */
  manualTotal?: number | null;
  /** Optional action hint for Apps Script webhooks supporting idempotent updates. */
  action?: "upsert_result";
}
