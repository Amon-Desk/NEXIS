import type {
  ColorPaletteEntry,
  ColorZoneKind,
  ExamData,
  LevelId,
  OptionStyle,
  Question,
  SectionLayout,
} from "@/types/exam";

/** Current canonical schema version for compiled exams. */
export const EXAM_SCHEMA_VERSION = 2;

/** Publication lifecycle status of an exam. */
export type ExamStatus = "draft" | "published";

/**
 * Validation severity levels (Anti-Softlock Policy):
 * - BLOCKER: prevents functional execution or reliable grading; blocks publication.
 * - WARNING: non-critical issue an administrator may explicitly acknowledge.
 * - INFO: optional improvement; never blocks.
 */
export type ValidationSeverity = "BLOCKER" | "WARNING" | "INFO";

export interface ValidationFinding {
  code: string;
  severity: ValidationSeverity;
  path: string;
  message: string;
}

export interface ValidationReport {
  valid: boolean;
  canPublish: boolean;
  blockers: ValidationFinding[];
  warnings: ValidationFinding[];
  infos: ValidationFinding[];
  findings: ValidationFinding[];
}

/** Supported exam section domains. */
export type TemplateSection = "listening" | "reading_writing";

/** Supported question types in canonical templates. */
export type TemplateQuestionType = Question["type"];

/** Required media slots for a template part. */
export type PartAssetRole =
  | "part_scene"
  | "word_bank"
  | "question_image"
  | "option_images";

/** Per-question type and option overrides for parts with mixed question types. */
export interface GoldenQuestionSpec {
  questionType: TemplateQuestionType;
  optionStyle?: OptionStyle;
  /** Number of MCQ options when questionType === "mcq" (e.g. 3 or 8). */
  mcqOptionCount?: number;
  /**
   * When true on an MCQ item, plain-text answer imports accept either an option
   * letter (A/B/C) or the option text and resolve it during compilation.
   */
  acceptTextAnswer?: boolean;
  /** Default true/false labels when questionType === "true_false". */
  trueFalseLabels?: [string, string];
  /** Default prompt when no extracted or existing prompt is present. */
  defaultPrompt?: string;
  /** True when the question is open-ended and requires manual teacher grading. */
  manualGrading?: boolean;
  /** Minimum word count guidance for extended writing tasks (e.g. Flyers Part 7 = 20). */
  minWords?: number;
}

/** Specification for one part inside a versioned Golden Template. */
export interface GoldenPartTemplate {
  /** Canonical part id, e.g. "l-p1", "rw-p4". */
  id: string;
  section: TemplateSection;
  partNumber: number;
  title: string;
  defaultInstruction: string;
  layout: SectionLayout;
  optionStyle?: OptionStyle;
  questionType: TemplateQuestionType;
  /** Number of Question entries emitted into `part.questions`. */
  questionCount: number;
  /** Total scorable response items in this part. */
  scorableItems: number;
  /** Number of MCQ options when questionType === "mcq" (e.g. 3 or 8). */
  mcqOptionCount?: number;
  /**
   * When true on an MCQ part, plain-text answer imports accept either an option
   * letter (A/B/C) or the option text and resolve it during compilation.
   */
  acceptTextAnswer?: boolean;
  /** Default true/false labels when questionType === "true_false". */
  trueFalseLabels?: [string, string];
  /**
   * Optional per-question overrides keyed by 1-based ordinal within the part
   * (e.g. `{ 6: { questionType: "mcq", mcqOptionCount: 3 } }`) for parts that
   * mix multiple question types. Unlisted ordinals inherit the part defaults.
   */
  questionSpecs?: Record<number, GoldenQuestionSpec>;
  /** Expected image/asset roles for this part. */
  requiredAssets: PartAssetRole[];
  /** Whether spatial annotations are required for this part. */
  spatialKind?: "point" | "color_and_text_region";
  /** Example & distractor treatment metadata. */
  examplesCount: number;
  distractorsAllowed: boolean;
  /** Scoring rule description. */
  scoring: "per_question" | "per_item" | "open_ended";
  /** True when the part is PDF-first (reference image carries the visual content). */
  pdfFirst: boolean;
}

/** Canonical, book-independent Golden Template for a Cambridge YLE level/edition. */
export interface GoldenExamTemplate {
  id: string;
  level: LevelId;
  edition: string;
  version: number;
  displayName: string;
  defaultDurationMin: number;
  totalParts: number;
  totalScorableItems: number;
  defaultPalette: ColorPaletteEntry[];
  parts: GoldenPartTemplate[];
}

/** Stable asset record inside the Asset Registry. */
export interface AssetRecord {
  /** Stable deterministic asset id, e.g. "movers/mv1-01/l-p1/scene.jpg". */
  id: string;
  /** R2 object key (normalized, no leading slash). */
  objectKey: string;
  examId: string;
  level: LevelId;
  partId?: string;
  role: "audio" | PartAssetRole;
  mimeType: string;
  width?: number;
  height?: number;
  verified?: boolean;
  byteSize?: number;
}

export interface AssetRegistryManifest {
  examId: string;
  level: LevelId;
  generatedAt: string;
  assets: AssetRecord[];
}

/**
 * Spatial annotations stored independently from answer keys.
 * All coordinates are normalized percentages (0..100, origin top-left).
 */
export interface PointAnnotation {
  id: string;
  type: "point";
  x: number;
  y: number;
  note?: string;
}

export interface RegionAnnotation {
  id: string;
  type: "region" | "text_region";
  x: number;
  y: number;
  w: number;
  h: number;
  /** Explicit interaction kind for color/text drop targets. */
  kind?: ColorZoneKind;
  isExample?: boolean;
  isDistractor?: boolean;
  note?: string;
}

export type SpatialAnnotation = PointAnnotation | RegionAnnotation;

/** Map of partId -> spatial annotations for that part. */
export type ExamSpatialAnnotations = Record<string, SpatialAnnotation[]>;

/** Extracted/authored answer entry for one part from plain-text or structured input. */
export interface ImportedPinAnswer {
  labelText: string;
  targetNote?: string;
  targetId?: string;
  isExample?: boolean;
}

export interface ImportedColorAnswer {
  kind: ColorZoneKind;
  acceptedColors?: string[];
  acceptedTexts?: string[];
  note?: string;
  zoneId?: string;
  isExample?: boolean;
}

export interface ImportedPartAnswers {
  partId: string;
  /** Simple answers (fill_blank, mcq option letter/id, true_false), each supporting alternatives. */
  items?: string[][];
  /** Pin-matching answers (Listening Part 1). */
  pins?: ImportedPinAnswer[];
  /** Colour/write answers (Listening Part 4/5). */
  colorZones?: ImportedColorAnswer[];
}

export interface AnswerKeyImportResult {
  templateId: string;
  parts: Record<string, ImportedPartAnswers>;
  findings: ValidationFinding[];
}

/** Optional extracted text prompts per part (only when not purely PDF-first). */
export interface ExtractedPartContent {
  instruction?: string;
  passage?: string;
  /** Optional prompt strings indexed by 0-based question index. */
  prompts?: string[];
  /** Optional MCQ option texts indexed by question index -> option id -> text. */
  optionTexts?: Record<number, Record<string, string>>;
  /** Optional distractor labels for image_pin_matching. */
  pinDistractors?: string[];
}

/** Input contract for the deterministic Exam Compiler. */
export interface ExamCompilerInput {
  id: string;
  level: LevelId;
  title: string;
  templateId: string;
  durationMin?: number;
  status?: ExamStatus;
  /** Optional existing exam to preserve authored data on recompile (resumable). */
  existingExam?: ExamData;
  /** Verified asset registry manifest (or map of partId/slot -> objectKey). */
  assets?: AssetRegistryManifest;
  /** Explicit audio object key override if not in asset manifest. */
  audioPath?: string;
  /** Imported answer key grouped by partId. */
  answerKey?: Record<string, ImportedPartAnswers>;
  /** Independent spatial annotations grouped by partId. */
  annotations?: ExamSpatialAnnotations;
  /** Optional extracted content per partId. */
  content?: Record<string, ExtractedPartContent>;
  /** Custom palette override for colour-drop parts. */
  palette?: ColorPaletteEntry[];
}

/** Protected grading key separated from student-facing exam payload. */
export interface ProtectedGradingKey {
  examId: string;
  level: LevelId;
  templateId: string;
  schemaVersion: number;
  /** Map of questionId -> protected answer definition. */
  answers: Record<string, unknown>;
}

export interface ExamCompileResult {
  exam: ExamData;
  gradingKey: ProtectedGradingKey;
  validation: ValidationReport;
}

export type HealthCheckStatus = "pass" | "warn" | "fail" | "skipped";

export interface HealthCheckItem {
  id:
    | "template_validity"
    | "question_counts"
    | "asset_availability"
    | "answer_completeness"
    | "spatial_annotations"
    | "renderer_compatibility"
    | "interaction_tests";
  label: string;
  status: HealthCheckStatus;
  summary: string;
  findings: ValidationFinding[];
}

export interface ExamHealthReport {
  examId: string;
  level: LevelId;
  templateId: string | null;
  status: ExamStatus;
  checkedAt: string;
  canPublish: boolean;
  blockerCount: number;
  warningCount: number;
  infoCount: number;
  unacknowledgedWarnings: ValidationFinding[];
  checks: HealthCheckItem[];
}
