import type {
  CertificateLevelId,
  ExamCategory,
  LevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

export interface CategoryOption {
  id: ExamCategory;
  label: string;
}

export interface CertificateLevelOption {
  id: CertificateLevelId;
  label: string;
}

/** Two-option top-level exam categories shared by Hub and Studio. */
export const EXAM_CATEGORIES: readonly CategoryOption[] = [
  { id: "certificate", label: "Chứng chỉ" },
  { id: "school", label: "Ôn thi ở trường" },
];

/** Ordered certificate levels shown in the Certificate switcher. */
export const CERTIFICATE_LEVELS: readonly CertificateLevelOption[] = [
  { id: "starters", label: "Starters" },
  { id: "movers", label: "Movers" },
  { id: "flyers", label: "Flyers" },
  { id: "ket", label: "KET" },
  { id: "pet", label: "PET" },
  { id: "ielts", label: "IELTS" },
];

/** School grades 1 through 12. */
export const SCHOOL_GRADES: readonly SchoolGrade[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
];

/** School semesters HK1 and HK2. */
export const SCHOOL_SEMESTERS: readonly {
  id: SchoolSemester;
  key: "1" | "2";
  label: string;
}[] = [
  { id: 1, key: "1", label: "HK1" },
  { id: 2, key: "2", label: "HK2" },
];

const CERT_LEVEL_SET: ReadonlySet<string> = new Set(
  CERTIFICATE_LEVELS.map((l) => l.id),
);

export function isExamCategory(value: unknown): value is ExamCategory {
  return value === "certificate" || value === "school";
}

export function isCertificateLevelId(
  value: unknown,
): value is CertificateLevelId {
  return typeof value === "string" && CERT_LEVEL_SET.has(value);
}

export function isLevelId(value: unknown): value is LevelId {
  return value === "school" || isCertificateLevelId(value);
}

export function isSchoolGrade(value: unknown): value is SchoolGrade {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 12
  );
}

export function isSchoolSemester(value: unknown): value is SchoolSemester {
  return value === 1 || value === 2;
}

export function parseSchoolGrade(value: string | null): SchoolGrade | null {
  if (!value) return null;
  const num = Number(value);
  return isSchoolGrade(num) ? num : null;
}

export function parseSchoolSemester(
  value: string | null,
): SchoolSemester | null {
  if (!value) return null;
  const num = Number(value);
  return isSchoolSemester(num) ? num : null;
}

/**
 * Classifies an exam or catalog item. Legacy items without `category` default
 * to `"certificate"` unless their storage `level` is `"school"`.
 */
export function resolveExamCategory(item: {
  category?: ExamCategory;
  level?: string;
}): ExamCategory {
  if (item.category === "school" || item.level === "school") return "school";
  return "certificate";
}

export function formatGradeLabel(grade: SchoolGrade): string {
  return `Lớp ${grade}`;
}

export function formatSemesterLabel(semester: SchoolSemester): string {
  return `HK${semester}`;
}

export function formatSchoolScope(
  grade: SchoolGrade,
  semester: SchoolSemester,
): string {
  return `Lớp ${grade} · HK${semester}`;
}

export function schoolBucketKey(
  grade: SchoolGrade,
  semester: SchoolSemester,
): string {
  return `${grade}:${semester}`;
}
