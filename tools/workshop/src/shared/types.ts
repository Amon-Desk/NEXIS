export type ExamCategory = "certificate" | "school";

export type ProjectKind = "exam" | "vocabulary";

export interface VocabularyBatchMeta {
  setTitle: string;
  description?: string;
  curriculum?: string;
  unit?: string;
  topic?: string;
  subtopic?: string;
}

export interface VocabRowDiagnostic {
  rowNumber: number;
  field: string;
  problem: string;
  guidance: string;
}

export interface VocabProposedSet {
  setKey: string;
  slug: string;
  title: string;
  category: ExamCategory;
  certificateLevel: string | null;
  topic: string | null;
  subtopic: string | null;
  grade: number | null;
  curriculum: string | null;
  semester: number | null;
  unit: string | null;
  itemCount: number;
}

export interface VocabDryRunReport {
  generatedAt: string;
  sourceFile: string;
  format: "csv" | "xlsx" | "json";
  totalRows: number;
  emptyRowsSkipped: number;
  validRows: number;
  invalidRows: number;
  newEntriesCount: number;
  existingMatchesCount: number;
  alreadyInSetCount: number;
  newAssociationsCount: number;
  potentialDuplicatesCount: number;
  conflictCount: number;
  proposedSets: VocabProposedSet[];
  rowDiagnostics: VocabRowDiagnostic[];
}

export type CertificateLevel =
  | "starters"
  | "movers"
  | "flyers"
  | "ket"
  | "pet"
  | "ielts";

export type ProjectLevel = CertificateLevel | "school";

export type BookAdapterId =
  | "auto_pdf_prep"
  | "movers_1"
  | "flyers_1"
  | "ket_1_2020"
  | "ielts_19"
  | "external_ai_authoring";

export type ProjectStatus = "active" | "completed" | "archived";

export type StageStatus =
  | "waiting"
  | "ready"
  | "running"
  | "completed"
  | "requires_review"
  | "failed";

export type FileBucket =
  | "pdfs"
  | "audio"
  | "keys"
  | "manifests"
  | "extracted"
  | "media"
  | "aiPacks"
  | "authored"
  | "vocabSources";

export interface ProjectFileEntry {
  id: string;
  name: string;
  relativePath: string;
  bucket: FileBucket;
  sizeBytes: number;
  addedAt: string;
  sourceOriginalName?: string;
}

export interface PipelineStageState {
  id: string;
  label: string;
  description: string;
  status: StageStatus;
  requiresConfirmation?: boolean;
  confirmationWarning?: string;
  manualNote?: string;
  lastRunAt?: string;
  durationMs?: number;
  inputFingerprint?: string;
  summary?: string;
  errorMessage?: string;
  artifactPaths: string[];
}

export interface ExamPreviewItem {
  fileName: string;
  relativePath: string;
  examId: string;
  title: string;
  category: string;
  level: string;
  templateId?: string;
  grade?: number;
  semester?: number;
  status: string;
  partCount: number;
  questionCount: number;
  scorableItemCount: number;
  hasAudio: boolean;
  answerIntegrityOk: boolean;
  duplicateInBatch: boolean;
  duplicateInRepo: boolean;
  existingRepoPath?: string;
  mediaTotal: number;
  mediaMissing: string[];
  mediaVerifiedInManifest: number;
  hasCompanionMeta: boolean;
  metaValidTags: number;
  metaInvalidTags: string[];
  errors: string[];
  warnings: string[];
  requiresManualReview: boolean;
  manualReviewReasons: string[];
}

export interface ValidationReport {
  generatedAt: string;
  totalFiles: number;
  validFiles: number;
  invalidFiles: number;
  duplicateCount: number;
  warningCount: number;
  errorCount: number;
  dryRunExecuted: boolean;
  dryRunPassed: boolean | null;
  dryRunSummary?: string;
  items: ExamPreviewItem[];
}

export interface TextFirstReport {
  generatedAt: string;
  sourcePdf: string;
  totalPages: number;
  tier1NativeTextPages: number;
  tier2OcrRecommendedPages: number;
  tier3TextPlusVisualPages: number;
  tier4ScanFallbackPages: number;
  flaggedReviewPages: number[];
  outputTextPath?: string;
  summary: string;
}

export interface ConsoleLogEntry {
  id: string;
  timestamp: string;
  level: "info" | "stdout" | "warn" | "error" | "success" | "artifact";
  operation: string;
  message: string;
  artifactPath?: string;
}

export interface ProjectManifest {
  schemaVersion: 1;
  projectKind?: ProjectKind;
  id: string;
  name: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  category: ExamCategory;
  level: ProjectLevel;
  qualification: string;
  grade?: number;
  semester?: 1 | 2;
  sourceExamIds: string[];
  bookAdapter: BookAdapterId;
  r2Bucket: string;
  notes: string;
  vocabMeta?: VocabularyBatchMeta;
  vocabReport?: VocabDryRunReport;
  files: Record<FileBucket, ProjectFileEntry[]>;
  stages: PipelineStageState[];
  textFirstReport?: TextFirstReport;
  validation?: ValidationReport;
  consoleHistory: ConsoleLogEntry[];
}

export interface CreateProjectInput {
  name: string;
  projectKind?: ProjectKind;
  category: ExamCategory;
  level: ProjectLevel;
  qualification: string;
  grade?: number;
  semester?: 1 | 2;
  sourceExamIds: string[];
  bookAdapter: BookAdapterId;
  r2Bucket?: string;
  notes?: string;
  vocabMeta?: VocabularyBatchMeta;
}

export interface WorkshopSettings {
  repoPath: string;
  workspaceDir: string;
  defaultR2Bucket: string;
  lastProjectId: string | null;
  setupCompleted: boolean;
}

export type ReadinessLevel = "ok" | "warn" | "error";

export interface ReadinessCheckItem {
  id:
    | "repo"
    | "node"
    | "python"
    | "wrangler"
    | "authoring_kit"
    | "r2"
    | "supabase";
  label: string;
  status: ReadinessLevel;
  detail: string;
  resolvedPath?: string;
}

export interface EnvReadinessReport {
  checkedAt: string;
  repoValid: boolean;
  nodeExecutable: string | null;
  pythonExecutable: string | null;
  pythonArgsPrefix: string[];
  wranglerAvailable: boolean;
  checks: ReadinessCheckItem[];
}

export interface RunStageOptions {
  confirmed?: boolean;
  allowOverwrite?: boolean;
  dryRunOnly?: boolean;
}

export interface StageRunResult {
  ok: boolean;
  project: ProjectManifest;
  message: string;
  requiresConfirmation?: boolean;
}

export interface AiPackExportResult {
  ok: boolean;
  zipPath: string;
  relativePath: string;
  includedFiles: string[];
  project: ProjectManifest;
}

export interface AuthorImportResult {
  ok: boolean;
  importedFiles: string[];
  skippedFiles: string[];
  project: ProjectManifest;
}

export interface ActiveOperationInfo {
  running: boolean;
  projectId: string | null;
  stageId: string | null;
  label: string | null;
  startedAt: string | null;
}

export interface ArtifactPreview {
  relativePath: string;
  fullPath: string;
  kind: "json" | "text" | "binary";
  sizeBytes: number;
  content?: string;
  truncated?: boolean;
}

export interface WorkshopApi {
  getSettings: () => Promise<WorkshopSettings>;
  updateSettings: (
    patch: Partial<WorkshopSettings>,
  ) => Promise<WorkshopSettings>;
  pickDirectory: (title: string) => Promise<string | null>;
  pickFiles: (options: {
    title: string;
    filters?: { name: string; extensions: string[] }[];
    multi?: boolean;
  }) => Promise<string[]>;
  checkEnvironment: (repoPath?: string) => Promise<EnvReadinessReport>;

  listProjects: () => Promise<ProjectManifest[]>;
  getProject: (projectId: string) => Promise<ProjectManifest | null>;
  createProject: (input: CreateProjectInput) => Promise<ProjectManifest>;
  duplicateProject: (projectId: string) => Promise<ProjectManifest>;
  updateProjectMeta: (
    projectId: string,
    patch: Partial<
      Pick<
        ProjectManifest,
        | "name"
        | "status"
        | "qualification"
        | "grade"
        | "semester"
        | "sourceExamIds"
        | "bookAdapter"
        | "r2Bucket"
        | "notes"
      >
    >,
  ) => Promise<ProjectManifest>;
  openProjectFolder: (projectId: string) => Promise<void>;
  revealArtifact: (projectId: string, relativePath: string) => Promise<void>;
  readArtifactPreview: (
    projectId: string,
    relativePath: string,
  ) => Promise<ArtifactPreview>;

  addSourceFiles: (
    projectId: string,
    bucket: "pdfs" | "audio" | "keys" | "manifests" | "vocabSources",
    sourcePaths: string[],
  ) => Promise<ProjectManifest>;
  removeProjectFile: (
    projectId: string,
    bucket: FileBucket,
    fileId: string,
  ) => Promise<ProjectManifest>;

  exportAiPack: (projectId: string) => Promise<AiPackExportResult>;
  importAuthoredFiles: (
    projectId: string,
    sourcePaths: string[],
    replaceFileName?: string,
  ) => Promise<AuthorImportResult>;
  validateProjectAuthored: (
    projectId: string,
    runRepoDryRun?: boolean,
  ) => Promise<ProjectManifest>;

  runStage: (
    projectId: string,
    stageId: string,
    options?: RunStageOptions,
  ) => Promise<StageRunResult>;
  runRemainingEligible: (projectId: string) => Promise<StageRunResult>;
  cancelActiveOperation: () => Promise<{ cancelled: boolean }>;
  getActiveOperation: () => Promise<ActiveOperationInfo>;
  clearConsoleHistory: (projectId: string) => Promise<ProjectManifest>;
  copySanitizedLogs: (projectId: string) => Promise<{ copiedChars: number }>;

  onConsoleLog: (listener: (entry: ConsoleLogEntry & { projectId: string }) => void) => () => void;
  onProjectUpdated: (listener: (project: ProjectManifest) => void) => () => void;
  onOperationState: (listener: (info: ActiveOperationInfo) => void) => () => void;
}
