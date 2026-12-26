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
  /** Shared dependency bundle key when multiple parts share an audio track or spread. */
  dependencyBundleKey: string | null;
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

/** Blueprint rule for one generated exam section/part. */
export interface BlueprintPartRule {
  id: string;
  title: string;
  /** Optional custom instruction for newly composed parts; atomic modules keep their own. */
  instruction?: string;
  compositionMode: CompositionMode;
  /** Required number of items (questions for composable; 1 module for atomic). */
  count: number;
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

export interface GeneratedExamProvenance {
  blueprintId: string;
  blueprintVersion: number;
  seed: string;
  generatedAt: string;
  sourceExamIds: string[];
  sourceModuleIds: string[];
  sourceQuestionBankIds: string[];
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
  moduleCount: number;
  questionCount: number;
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
