import { getAllCatalogs, getSchoolCatalog } from "@/lib/catalog";
import { isSchoolGrade, isSchoolSemester } from "@/lib/category";
import { detectExamLevel, detectSchoolScope } from "@/lib/leaderboardLevel";
import { supabaseRequest } from "@/lib/server/supabase";
import type { LeaderboardEntry, LeaderboardRange } from "@/lib/types/hub";
import type {
  CertificateLevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

/**
 * Public Hub leaderboard backed by `exam_results`. Server-only: the query runs
 * with the service-role key, so no RLS policy is needed for students to read
 * the anonymised top list through `/api/hub/leaderboard`.
 */

/** Only the columns the leaderboard renders. */
const LEADERBOARD_COLUMNS =
  "student_name,student_class,score,total_questions,percentage,duration_seconds,exam_id,exam_title,submitted_at";

/** How many attempts are pulled before picking each student's best one. */
const FETCH_LIMIT = 500;

/** Number of ranked rows returned to the Hub. */
export const LEADERBOARD_SIZE = 10;

/** Length of the "this week" window in days. */
const WEEK_DAYS = 7;

export type LeaderboardFilter =
  | { category: "certificate"; level: CertificateLevelId }
  | { category: "school"; grade: SchoolGrade; semester: SchoolSemester };

/** Subset of `exam_results` used here; malformed values are tolerated. */
interface LeaderboardRow {
  student_name?: string | null;
  student_class?: string | null;
  score?: number | null;
  total_questions?: number | null;
  percentage?: number | null;
  duration_seconds?: number | null;
  exam_id?: string | null;
  exam_title?: string | null;
  submitted_at?: string | null;
}

type ExamScopeMeta =
  | { category: "certificate"; level: CertificateLevelId }
  | { category: "school"; grade: SchoolGrade; semester: SchoolSemester };

interface Candidate {
  scope: ExamScopeMeta | null;
  studentName: string;
  studentClass: string | null;
  score: number;
  total: number;
  /** 0-100 score rate used for ranking. */
  rate: number;
  examId: string;
  examTitle: string | null;
  durationSeconds: number | null;
  submittedAt: string;
}

/** Numeric column value, tolerating PostgREST strings but never `null`. */
function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

async function buildCatalogScopeLookup(): Promise<Map<string, ExamScopeMeta>> {
  const map = new Map<string, ExamScopeMeta>();
  try {
    const [certCatalogs, schoolCatalog] = await Promise.all([
      getAllCatalogs(),
      getSchoolCatalog(),
    ]);
    for (const [level, items] of Object.entries(certCatalogs) as [
      CertificateLevelId,
      { id: string }[],
    ][]) {
      for (const item of items) {
        map.set(item.id.toLowerCase(), { category: "certificate", level });
      }
    }
    for (const item of schoolCatalog) {
      if (isSchoolGrade(item.grade) && isSchoolSemester(item.semester)) {
        map.set(item.id.toLowerCase(), {
          category: "school",
          grade: item.grade,
          semester: item.semester,
        });
      }
    }
  } catch {
    // Fall back to id/title heuristics if catalog read fails.
  }
  return map;
}

function resolveCandidateScope(
  examId: string,
  examTitle: string | null,
  lookup: Map<string, ExamScopeMeta>,
): ExamScopeMeta | null {
  const known = lookup.get(examId.toLowerCase());
  if (known) return known;

  const school = detectSchoolScope(examId, examTitle);
  if (school) {
    return {
      category: "school",
      grade: school.grade,
      semester: school.semester,
    };
  }

  const level = detectExamLevel(examId, examTitle);
  if (level) {
    return { category: "certificate", level };
  }

  return null;
}

function matchesFilter(
  scope: ExamScopeMeta | null,
  filter: LeaderboardFilter,
): boolean {
  if (!scope || scope.category !== filter.category) return false;
  if (filter.category === "certificate" && scope.category === "certificate") {
    return scope.level === filter.level;
  }
  if (filter.category === "school" && scope.category === "school") {
    return scope.grade === filter.grade && scope.semester === filter.semester;
  }
  return false;
}

function toCandidate(
  row: LeaderboardRow,
  lookup: Map<string, ExamScopeMeta>,
): Candidate | null {
  const studentName = row.student_name?.trim();
  const examId = row.exam_id?.trim();
  const submittedAt = row.submitted_at?.trim();
  if (!studentName || !examId || !submittedAt) return null;

  const score = toFiniteNumber(row.score);
  const total = toFiniteNumber(row.total_questions);
  if (score === null || total === null || total <= 0) return null;

  const storedPercentage = toFiniteNumber(row.percentage);
  const rate = storedPercentage ?? (score / total) * 100;

  return {
    scope: resolveCandidateScope(examId, row.exam_title ?? null, lookup),
    studentName,
    studentClass: row.student_class?.trim() || null,
    score,
    total,
    rate,
    examId,
    examTitle: row.exam_title ?? null,
    durationSeconds: toFiniteNumber(row.duration_seconds),
    submittedAt,
  };
}

/** Higher rate wins; equal rates fall back to the higher raw score. */
function isBetterAttempt(next: Candidate, current: Candidate): boolean {
  if (next.rate !== current.rate) return next.rate > current.rate;
  if (next.score !== current.score) return next.score > current.score;
  return Date.parse(next.submittedAt) > Date.parse(current.submittedAt);
}

/** Best attempt per student, ignoring case so `An` and `an` are one student. */
function bestPerStudent(candidates: Candidate[]): Candidate[] {
  const best = new Map<string, Candidate>();

  for (const candidate of candidates) {
    const key = `${candidate.studentName.toLowerCase()}|${(candidate.studentClass ?? "").toLowerCase()}`;
    const current = best.get(key);
    if (!current || isBetterAttempt(candidate, current)) {
      best.set(key, candidate);
    }
  }

  return [...best.values()];
}

function rankEntries(candidates: Candidate[]): LeaderboardEntry[] {
  return [...candidates]
    .sort(
      (a, b) =>
        b.rate - a.rate ||
        b.score - a.score ||
        Date.parse(a.submittedAt) - Date.parse(b.submittedAt),
    )
    .slice(0, LEADERBOARD_SIZE)
    .map((candidate, index) => ({
      rank: index + 1,
      studentName: candidate.studentName,
      studentClass: candidate.studentClass,
      score: candidate.score,
      total: candidate.total,
      percentage: Math.round(candidate.rate * 10) / 10,
      examId: candidate.examId,
      examTitle: candidate.examTitle,
      durationSeconds: candidate.durationSeconds,
      submittedAt: candidate.submittedAt,
    }));
}

/** Top `LEADERBOARD_SIZE` best-per-student scores of one category scope and window. */
export async function fetchLeaderboard(
  filter: LeaderboardFilter,
  range: LeaderboardRange,
  now: number = Date.now(),
): Promise<LeaderboardEntry[]> {
  const query = [
    `select=${LEADERBOARD_COLUMNS}`,
    // Score rates decide the rank; the DB order only shapes the fetched slice.
    "order=percentage.desc.nullslast,score.desc,submitted_at.desc",
    `limit=${FETCH_LIMIT}`,
  ];

  if (range === "week") {
    const since = new Date(now - WEEK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    query.push(`submitted_at=gte.${encodeURIComponent(since)}`);
  }

  const [rows, lookup] = await Promise.all([
    supabaseRequest<LeaderboardRow[]>({
      method: "GET",
      path: `exam_results?${query.join("&")}`,
    }),
    buildCatalogScopeLookup(),
  ]);

  const candidates = (rows ?? [])
    .map((row) => toCandidate(row, lookup))
    .filter((candidate): candidate is Candidate => candidate !== null)
    .filter((candidate) => matchesFilter(candidate.scope, filter));

  return rankEntries(bestPerStudent(candidates));
}
