import {
  isSchoolGrade,
  isSchoolSemester,
} from "@/lib/category";
import type {
  CertificateLevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

/**
 * `exam_results` stores no level/category column, so the Hub derives the
 * certificate level or school (grade + semester) scope of a result from its
 * exam id/title when catalog metadata is not available. Results that match
 * nothing are left out of every leaderboard.
 */

const LEVEL_PREFIXES: readonly (readonly [string, CertificateLevelId])[] = [
  ["sta-", "starters"],
  ["st-", "starters"],
  ["mov-", "movers"],
  ["mv-", "movers"],
  ["fly-", "flyers"],
  ["fl-", "flyers"],
  ["ket-", "ket"],
  ["pet-", "pet"],
  ["ielts-", "ielts"],
];

const LEVEL_KEYWORDS: readonly (readonly [string, CertificateLevelId])[] = [
  ["starters", "starters"],
  ["movers", "movers"],
  ["flyers", "flyers"],
  ["ket", "ket"],
  ["pet", "pet"],
  ["ielts", "ielts"],
];

/** Whole-word keyword match, so `pet` never matches inside `trumpet`. */
function hasKeyword(text: string, keyword: string): boolean {
  return new RegExp(`\\b${keyword}\\b`).test(text);
}

export interface SchoolScope {
  grade: SchoolGrade;
  semester: SchoolSemester;
}

/**
 * Derives school grade (1-12) and semester (1-2) from exam id or title.
 * Matches patterns like `g9-hk1-01`, `grade9-s2`, `lop-6-hk1`, `Lớp 9 · HK1`.
 */
export function detectSchoolScope(
  examId: string,
  examTitle: string | null,
): SchoolScope | null {
  const id = examId.trim().toLowerCase();
  const title = examTitle?.trim().toLowerCase() ?? "";
  const combined = `${id} ${title}`;

  const gradeMatch =
    /(?:^|[\s_-])(?:g|grade|lop|lớp)[\s_-]?(\d{1,2})(?:\b|[_-])/.exec(combined);
  const semesterMatch =
    /(?:^|[\s_-])(?:hk|s|sem|semester|học\s*kỳ|hoc\s*ky)[\s_-]?([12])(?:\b|[_-])/.exec(
      combined,
    );

  if (!gradeMatch || !semesterMatch) return null;
  const grade = Number(gradeMatch[1]);
  const semester = Number(semesterMatch[1]);
  if (!isSchoolGrade(grade) || !isSchoolSemester(semester)) return null;
  return { grade, semester };
}

/** Derives the certificate level of a stored result; null when nothing matches. */
export function detectExamLevel(
  examId: string,
  examTitle: string | null,
): CertificateLevelId | null {
  // Never classify a school exam as a certificate exam.
  if (detectSchoolScope(examId, examTitle)) return null;

  const id = examId.trim().toLowerCase();

  for (const [prefix, level] of LEVEL_PREFIXES) {
    if (id.startsWith(prefix)) return level;
  }

  const text = `${id} ${examTitle?.toLowerCase() ?? ""}`;
  for (const [keyword, level] of LEVEL_KEYWORDS) {
    if (hasKeyword(text, keyword)) return level;
  }

  return null;
}
