import type {
  CertificateLevelId,
  ExamCategory,
  ExamData,
  LevelId,
  OptionStyle,
  Question,
  SchoolGrade,
  SchoolSemester,
  SectionLayout,
} from "@/types/exam";
import type { TaxonomyDomain } from "./taxonomy";

/**
 * Modular Exam Architecture & Unified Question Bank types.
 *
 * Four strict responsibilities:
 * - ExamData JSON: authoritative content, answers, media, layout, scoring.
 * - Metadata: classification, taxonomy, difficulty, compatibility, audit state.
 * - Blueprint: composition rules for assembling resolved ExamData.
 * - Exam Engine: executes any valid resolved ExamData without modification.
 */

export type CompositionMode = "atomic" | "composable";

/** Three-level modular dependency granularity. Paper-level takes precedence. */
export type DependencyScope = "question" | "part" | "paper";

/** Audio dependency classification discovered during retroactive audit. */
export type AudioDependencyType =
  | "none"
  | "exam-shared"
  | "paper-shared"
  | "part-local"
  | "cross-part"
  | "uncertain";

/** Independent session & exam-level composition modes (Section 12). */
export type ExamSessionMode = "practice" | "test";
export type ExamCompositionMode = "fixed" | "generated";

/** Provisional editorial classification (not a psychometrically calibrated IRT value). */
export type EditorialDifficulty = "easy" | "medium" | "hard" | "unclassified";

export type MetadataAuditStatus =
  | "unclassified"
  | "classified"
  | "needs_review"
  | "verified";

export type SourceOrigin = "bundled" | "override";

export interface SourceReference {
  origin: SourceOrigin;
  level: LevelId;
  examId: string;
  partId: string;
  questionId?: string;
  /** SHA-256 content hash of the source exam JSON for drift/version detection. */
  sourceHash: string;
}

export interface MediaDependencies {
  audioPaths: string[];
  imagePaths: string[];
  hasPassage: boolean;
  hasCoordinates: boolean;
  hasSpread?: boolean;
  /** Shared dependency bundle key when multiple parts share an audio track or spread. */
  dependencyBundleKey: string | null;
  /** Granularity scope governing selection precedence (`paper` > `part` > `question`). */
  dependencyScope: DependencyScope;
  /** Audio dependency classification for listening/audio-dependent content. */
  audioDependencyType: AudioDependencyType;
  /** Playback start offset in seconds when part uses timestamped shared audio. */
  audioStartSec: number | null;
  /**
   * Explicitly true ONLY when separate compatible audio assets, instructions,
   * and playback dependencies have been verified for independent part selection.
   * Defaults to false (paper-level atomicity).
   */
  independentPartVerified?: boolean;
}

export interface CertificateMetadataProfile {
  profile: "certificate";
  category: "certificate";
  qualification: CertificateLevelId;
  paper: "listening" | "reading-writing" | "reading" | "writing" | "speaking" | "mixed";
  /** Actual assessment format, not merely positional index (e.g. `movers.rw.vocabulary-cloze`). */
  canonicalPartType: string;
  taskType: string;
  difficulty: EditorialDifficulty;
  compositionMode: CompositionMode;
  blueprintCompatibility: string[];
}

export interface SchoolMetadataProfile {
  profile: "school";
  category: "school";
  /** Identified curriculum name (e.g. "Global Success") or null if not explicitly stated. */
  curriculum: string | null;
  /** Derived directly from authoritative ExamData.grade. */
  grade: SchoolGrade | null;
  /** Derived directly from authoritative ExamData.semester. */
  semester: SchoolSemester | null;
  /** Only populated when explicitly identifiable; never guessed. */
  unit: string | null;
  skill: TaxonomyDomain;
  topic: string;
  subtopic: string | null;
  taskType: string;
  difficulty: EditorialDifficulty;
  compositionMode: CompositionMode;
  blueprintCompatibility: string[];
}

export type ClassificationProfile =
  | CertificateMetadataProfile
  | SchoolMetadataProfile;

/** Indivisible Paper-Level Module (e.g. a complete Listening paper sharing audio). */
export interface PaperModuleRecord {
  /** Stable paper module ID: `${level}:${examId}:paper:${paper}`. */
  paperModuleId: string;
  source: SourceReference;
  category: ExamCategory;
  level: LevelId;
  paper: CertificateMetadataProfile["paper"];
  /** Canonical paper type (e.g. `movers.listening.full-paper`). */
  canonicalPaperType: string;
  /** Constituent part IDs in exact original source order. */
  partIds: string[];
  /** Constituent PartModuleRecord IDs in exact original source order. */
  partModuleIds: string[];
  /** Canonical part types in exact original source order. */
  canonicalPartTypes: string[];
  partCount: number;
  questionCount: number;
  totalPoints: number;
  /** Shared exam-level or paper-level audio path, if applicable. */
  sharedAudioPath: string | null;
  /** Playback timestamps per part in exact original source order. */
  audioStartOffsets: Array<{ partId: string; audioStartSec: number | null }>;
  dependencyScope: "paper";
  mediaDependencies: MediaDependencies;
  taxonomyTags: string[];
  auditStatus: MetadataAuditStatus;
  auditNotes: string[];
}

/** Reusable Part Module registered from an original ExamPart. */
export interface PartModuleRecord {
  /** Stable module ID: `${level}:${examId}:${partId}`. */
  moduleId: string;
  source: SourceReference;
  category: ExamCategory;
  level: LevelId;
  grade: SchoolGrade | null;
  semester: SchoolSemester | null;
  title: string;
  instructionFingerprint: string;
  layout: SectionLayout;
  optionStyle: OptionStyle | null;
  questionTypes: Question["type"][];
  questionCount: number;
  totalPoints: number;
  compositionMode: CompositionMode;
  /** Dependency scope (`paper` parts cannot be independently selected by part rules). */
  dependencyScope: DependencyScope;
  /** Parent paper module ID when `dependencyScope === "paper"`; null otherwise. */
  paperModuleId: string | null;
  /** Compatibility key required to merge composable items into one part. */
  compatibilityKey: string | null;
  mediaDependencies: MediaDependencies;
  taxonomyTags: string[];
  profile: ClassificationProfile;
  auditStatus: MetadataAuditStatus;
  auditNotes: string[];
}

/** Individual Question registered in the Unified Question Bank. */
export interface QuestionBankRecord {
  /** Stable question bank ID: `${level}:${examId}:${partId}:${questionId}`. */
  bankId: string;
  moduleId: string;
  source: SourceReference;
  category: ExamCategory;
  level: LevelId;
  grade: SchoolGrade | null;
  semester: SchoolSemester | null;
  questionType: Question["type"];
  points: number;
  compositionMode: CompositionMode;
  /** Dependency scope (`paper` / `part` / `question`). */
  dependencyScope: DependencyScope;
  /** Parent paper module ID when `dependencyScope === "paper"`; null otherwise. */
  paperModuleId: string | null;
  /** Matches PartModuleRecord.compatibilityKey when composable; null when atomic. */
  compatibilityKey: string | null;
  mediaDependencies: MediaDependencies;
  skill: TaxonomyDomain;
  taxonomyTags: string[];
  difficulty: EditorialDifficulty;
  profile: ClassificationProfile;
  auditStatus: MetadataAuditStatus;
  auditNotes: string[];
}

/** Blueprint rule for one generated exam section/part or complete paper bundle. */
export interface BlueprintPartRule {
  id: string;
  title: string;
  /** Optional custom instruction for newly composed parts; atomic modules keep their own. */
  instruction?: string;
  compositionMode: CompositionMode;
  /**
   * Dependency scope for this rule. Defaults to `"question"` for composable rules
   * and `"part"` for atomic rules. Set to `"paper"` for complete Listening papers.
   */
  dependencyScope?: DependencyScope;
  /** Required number of items (questions for composable; 1 module/paper for atomic). */
  count: number;
  /** Eligible canonical paper types when `dependencyScope === "paper"`. */
  canonicalPaperTypes?: string[];
  /** Required number of parts in the selected paper bundle (optional guard). */
  expectedPartCount?: number;
  /** Required canonical part types in exact order for a paper bundle (optional guard). */
  expectedCanonicalPartTypes?: string[];
  /** Eligible canonical part types (Certificate) or compatibility keys (School). */
  canonicalPartTypes?: string[];
  compatibilityKeys?: string[];
  requiredTaxonomyPrefixes?: string[];
  excludedTaxonomyPrefixes?: string[];
  /** Optional target difficulty distribution (provisional editorial weights). */
  difficultyMix?: Partial<Record<EditorialDifficulty, number>>;
  /** Optional rendering layout for composable parts. */
  layout?: SectionLayout;
  optionStyle?: OptionStyle;
}

/** Composition blueprint specifying how to compile a complete ExamData. */
export interface ExamBlueprint {
  blueprintId: string;
  version: number;
  title: string;
  description: string;
  category: ExamCategory;
  level: LevelId;
  grade?: SchoolGrade;
  semester?: SchoolSemester;
  curriculum?: string;
  durationMin: number;
  /**
   * True when this blueprint is approved for live generated exams.
   * Certificate blueprints stay disabled until format-specific compatibility is verified.
   */
  enabledForGeneration: boolean;
  parts: BlueprintPartRule[];
}

export interface BlueprintPartFeasibility {
  partId: string;
  title: string;
  compositionMode: CompositionMode;
  dependencyScope: DependencyScope;
  requiredCount: number;
  availableCount: number;
  verifiedAvailableCount: number;
  feasible: boolean;
  verifiedFeasible: boolean;
  missingReason: string | null;
}

export interface BlueprintFeasibilityReport {
  blueprintId: string;
  feasible: boolean;
  verifiedPoolFeasible: boolean;
  parts: BlueprintPartFeasibility[];
  missingRequirements: string[];
}

export interface ClassificationCoverageReport {
  totalSources: number;
  totalModules: number;
  totalQuestions: number;
  modulesByStatus: Record<MetadataAuditStatus, number>;
  questionsByStatus: Record<MetadataAuditStatus, number>;
  classifiedModulePct: number;
  classifiedQuestionPct: number;
  verifiedModulePct: number;
  verifiedQuestionPct: number;
  staleModules: number;
  staleQuestions: number;
}

/** Teacher Drop Profile weight per source examination: 0=Excluded, 1=Normal, 2=Preferred. */
export type SourceWeight = 0 | 1 | 2;

/** Resolved teacher-scoped source weight configuration for a single examination scope. */
export interface TeacherDropProfileConfig {
  scopeKey: string;
  version: number;
  /** Map of `${level}:${examId}` -> 0 | 1 | 2. Unlisted sources default to 1 (Normal). */
  sourceWeights: Record<string, SourceWeight>;
}

/** Builds the canonical scope key for Teacher Drop Profile storage and lookup. */
export function buildDropProfileScopeKey(scope: {
  category: ExamCategory;
  level: string;
  grade?: number | null;
  semester?: number | null;
}): string {
  if (scope.category === "school") {
    return `school:g${scope.grade ?? 0}:s${scope.semester ?? 0}`;
  }
  return `certificate:${scope.level}`;
}

export interface GeneratedExamProvenance {
  blueprintId: string;
  blueprintVersion: number;
  seed: string;
  generatedAt: string;
  sourceExamIds: string[];
  sourcePaperModuleIds: string[];
  sourceModuleIds: string[];
  sourceQuestionBankIds: string[];
  /** Applied Teacher Drop Profile snapshot when compiled for a teacher-associated simulation. */
  dropProfile?: TeacherDropProfileConfig | null;
}

/** Immutable generated exam snapshot compatible with the existing Exam Engine. */
export interface GeneratedExamInstance {
  generatedId: string;
  level: LevelId;
  category: ExamCategory;
  blueprintId: string;
  blueprintVersion: number;
  provenance: GeneratedExamProvenance;
  /** Authoritative resolved ExamData passed directly to ExamShell. */
  resolvedExam: ExamData;
}

export interface RegistrySnapshot {
  sourceCount: number;
  paperCount: number;
  moduleCount: number;
  questionCount: number;
  paperModules: PaperModuleRecord[];
  modules: PartModuleRecord[];
  questions: QuestionBankRecord[];
  /** Indexed source exams keyed by `${level}:${examId}` for content resolution. */
  sourceExams: Map<string, { exam: ExamData; origin: SourceOrigin; sourceHash: string }>;
}

/** Runtime-agnostic structural guard for ExamData JSON objects. */
export function isExamDataShape(value: unknown): value is ExamData {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<ExamData>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.durationMin === "number" &&
    Array.isArray(candidate.parts)
  );
}
