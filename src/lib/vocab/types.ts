import type {
  CertificateLevelId,
  ExamCategory,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

export type VocabularySetStatus = "draft" | "published";

/** Universal TSV template copied by teachers in STUDIO Quick Import. */
export const VOCABULARY_QUICK_IMPORT_TEMPLATE =
  "word\tmeaning_vi\tpart_of_speech\tipa\tdefinition_en\texample\n" +
  "journey\thành trình\tnoun\t/ˈdʒɜːni/\ta trip\tWe went on a journey.";

export interface VocabularyEntry {
  id: string;
  word: string;
  wordNormalized: string;
  partOfSpeech: string | null;
  meaningVi: string;
  meaningNormalized: string;
  definitionEn: string | null;
  exampleSentence: string | null;
  ipa: string | null;
  acceptedAlternatives: string[];
  audioPath: string | null;
  imagePath: string | null;
  sourceInfo: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VocabularyEntryInput {
  word: string;
  meaningVi: string;
  partOfSpeech?: string | null;
  definitionEn?: string | null;
  exampleSentence?: string | null;
  ipa?: string | null;
  acceptedAlternatives?: string[];
  audioPath?: string | null;
  imagePath?: string | null;
  sourceInfo?: string | null;
}

export interface VocabularySet {
  id: string;
  slug: string | null;
  title: string;
  description: string | null;
  category: ExamCategory;
  certificateLevel: CertificateLevelId | null;
  topic: string | null;
  subtopic: string | null;
  grade: SchoolGrade | null;
  curriculum: string | null;
  semester: SchoolSemester | null;
  unit: string | null;
  status: VocabularySetStatus;
  displayOrder: number;
  publishedAt: string | null;
  publishedBy: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VocabularySetSummary extends VocabularySet {
  entryCount: number;
}

export interface VocabularySetDetail extends VocabularySet {
  entries: VocabularyEntry[];
}

export interface VocabularyEntryWithSets extends VocabularyEntry {
  sets: Array<{
    id: string;
    title: string;
    status: VocabularySetStatus;
    category: ExamCategory;
    certificateLevel: CertificateLevelId | null;
    grade: SchoolGrade | null;
    semester: SchoolSemester | null;
    topic: string | null;
    unit: string | null;
  }>;
  missingFields: string[];
  hasPotentialDuplicate: boolean;
}

export interface VocabularyScopeFilter {
  category?: ExamCategory;
  certificateLevel?: CertificateLevelId;
  grade?: SchoolGrade;
  semester?: SchoolSemester;
  status?: VocabularySetStatus;
}

export interface VocabularySetInput {
  title: string;
  description?: string | null;
  category: ExamCategory;
  certificateLevel?: CertificateLevelId | null;
  topic?: string | null;
  subtopic?: string | null;
  grade?: SchoolGrade | null;
  curriculum?: string | null;
  semester?: SchoolSemester | null;
  unit?: string | null;
  displayOrder?: number;
  slug?: string | null;
}

export type DuplicateCandidateStatus =
  | "new_entry"
  | "existing_match_already_in_set"
  | "existing_match_new_association"
  | "linguistic_conflict"
  | "invalid_entry";

export interface DuplicateMatchResult {
  status: Exclude<DuplicateCandidateStatus, "invalid_entry">;
  matchedEntry: VocabularyEntry | null;
  conflictEntries: VocabularyEntry[];
  reason: string;
}

export interface VocabularyBatchClassification {
  category: ExamCategory;
  certificateLevel?: CertificateLevelId | null;
  topic?: string | null;
  subtopic?: string | null;
  grade?: SchoolGrade | null;
  curriculum?: string | null;
  semester?: SchoolSemester | null;
  unit?: string | null;
  setTitle: string;
  description?: string | null;
}

export interface VocabularyRowDiagnostic {
  rowNumber: number;
  field: string;
  problem: string;
  guidance: string;
}

export interface VocabularyImportCandidate {
  rowNumber: number;
  word: string;
  meaningVi: string;
  partOfSpeech: string | null;
  definitionEn: string | null;
  exampleSentence: string | null;
  ipa: string | null;
  acceptedAlternatives: string[];
  audioPath: string | null;
  imagePath: string | null;
  sourceInfo: string | null;
  topic: string | null;
  subtopic: string | null;
  unit: string | null;
  targetSetKey: string;
  targetSetTitle: string;
  targetSetSlug: string;
  status: DuplicateCandidateStatus;
  matchedEntryId: string | null;
  reason: string;
}

export interface VocabularyProposedSet {
  setKey: string;
  slug: string;
  title: string;
  category: ExamCategory;
  certificateLevel: CertificateLevelId | null;
  topic: string | null;
  subtopic: string | null;
  grade: SchoolGrade | null;
  curriculum: string | null;
  semester: SchoolSemester | null;
  unit: string | null;
  itemCount: number;
}

export interface VocabularyDryRunReport {
  generatedAt: string;
  sourceFile: string;
  format: "csv" | "tsv" | "xlsx" | "json" | "markdown";
  batchClassification: VocabularyBatchClassification;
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
  proposedSets: VocabularyProposedSet[];
  rowDiagnostics: VocabularyRowDiagnostic[];
  candidates: VocabularyImportCandidate[];
}
