import {
  getWeeklyLeaderboardCycle,
  isTimestampInWeeklyCycle,
} from "@/lib/leaderboardCycle";
import {
  getSupportedSkillScopesForBlueprint,
  isSkillScope,
  resolveSkillScopeFromProvenance,
} from "@/lib/modular/skillScopes";
import type { SkillScope } from "@/lib/modular/types";
import { resolveBlueprintForScope } from "@/lib/server/modularRuntime";
import { supabaseRequest } from "@/lib/server/supabase";
import type { LeaderboardEntry, LeaderboardRange } from "@/lib/types/hub";
import type {
  CertificateLevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

/**
 * Dedicated Ranked Test Leaderboard backed by `exam_results`.
 *
 * Server-only: reads with service_role so no public RLS policy is needed.
 * Strictly filters for server-graded, generated Ranked Test submissions
 * (`is_ranked=true`, `server_graded=true`, `composition_mode='generated'`)
 * matching the active Hub scope's Blueprint. Never mixes historical fixed-exam
 * results and never exposes teacher emails, class info, submission codes, or
 * private identity keys.
 */

const LEADERBOARD_COLUMNS =
  "id,student_name,score,total_questions,percentage,duration_seconds,exam_id,exam_title,blueprint_id,blueprint_version,provenance,ranked_student_key,submitted_at";

const FETCH_LIMIT = 500;
export const LEADERBOARD_SIZE = 10;

export type LeaderboardFilter =
  | { category: "certificate"; level: CertificateLevelId }
  | { category: "school"; grade: SchoolGrade; semester: SchoolSemester };

export interface RankedLeaderboardRow {
  id?: string | null;
  student_name?: string | null;
  score?: number | null;
  total_questions?: number | null;
  percentage?: number | null;
  duration_seconds?: number | null;
  exam_id?: string | null;
  exam_title?: string | null;
  blueprint_id?: string | null;
  blueprint_version?: number | null;
  provenance?: unknown;
  ranked_student_key?: string | null;
  submitted_at?: string | null;
  is_ranked?: boolean | null;
  server_graded?: boolean | null;
  composition_mode?: string | null;
  grading_status?: string | null;
  pending_manual_count?: number | null;
}

export interface RankedCandidate {
  /** Reliable server-side identity key; never returned to clients. */
  identityKey: string;
  studentName: string;
  score: number;
  total: number;
  /** Normalized 0–100 score percentage (primary ranking criterion). */
  percentage: number;
  examId: string;
  examTitle: string | null;
  blueprintId: string | null;
  blueprintVersion: number | null;
  /** Informational metadata only — never used as primary rank criterion. */
  durationSeconds: number | null;
  submittedAt: string;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizePct(score: number, total: number, stored: number | null): number {
  const raw = stored !== null ? stored : (score / total) * 100;
  return Math.round(raw * 10) / 10;
}

function toRankedCandidate(row: RankedLeaderboardRow): RankedCandidate | null {
  const studentName = row.student_name?.trim();
  const examId = row.exam_id?.trim();
  const submittedAt = row.submitted_at?.trim();
  if (!studentName || !examId || !submittedAt) return null;

  const score = toFiniteNumber(row.score);
  const total = toFiniteNumber(row.total_questions);
  if (score === null || total === null || total <= 0) return null;

  const storedPercentage = toFiniteNumber(row.percentage);
  const percentage = normalizePct(score, total, storedPercentage);

  // Never assume identical display names represent the same student:
  // only deduplicate when a reliable server-computed `ranked_student_key` exists.
  const identityKey = row.ranked_student_key?.trim()
    ? `key:${row.ranked_student_key.trim()}`
    : `row:${row.id ?? `${examId}:${submittedAt}`}`;

  return {
    identityKey,
    studentName,
    score,
    total,
    percentage,
    examId,
    examTitle: row.exam_title ?? null,
    blueprintId: row.blueprint_id ?? null,
    blueprintVersion: toFiniteNumber(row.blueprint_version),
    durationSeconds: toFiniteNumber(row.duration_seconds),
    submittedAt,
  };
}

/** Higher normalized percentage wins; equal percentages keep the earliest achievement. */
function isBetterRankedAttempt(
  next: RankedCandidate,
  current: RankedCandidate,
): boolean {
  if (next.percentage !== current.percentage) {
    return next.percentage > current.percentage;
  }
  if (next.score !== current.score) {
    return next.score > current.score;
  }
  return Date.parse(next.submittedAt) < Date.parse(current.submittedAt);
}

/**
 * Selects each student's best eligible result using their reliable server-side
 * `identityKey`. Distinct students with identical display names stay separate.
 */
export function selectBestPerIdentity(
  candidates: readonly RankedCandidate[],
): RankedCandidate[] {
  const best = new Map<string, RankedCandidate>();

  for (const candidate of candidates) {
    const current = best.get(candidate.identityKey);
    if (!current || isBetterRankedAttempt(candidate, current)) {
      best.set(candidate.identityKey, candidate);
    }
  }

  return [...best.values()];
}

/**
 * Ranks deduplicated candidates by normalized score percentage.
 * Tied percentages share the same rank (standard competition ranking: 1, 1, 3).
 * Elapsed time is informational metadata only and never breaks ties.
 */
export function rankLeaderboardCandidates(
  candidates: readonly RankedCandidate[],
  limit: number = LEADERBOARD_SIZE,
): LeaderboardEntry[] {
  const sorted = [...candidates].sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return Date.parse(a.submittedAt) - Date.parse(b.submittedAt);
  });

  const entries: LeaderboardEntry[] = [];
  let currentRank = 1;

  for (let i = 0; i < sorted.length && entries.length < limit; i += 1) {
    const candidate = sorted[i];
    if (i > 0 && candidate.percentage < sorted[i - 1].percentage) {
      currentRank = i + 1;
    }

    entries.push({
      rank: currentRank,
      studentName: candidate.studentName,
      score: candidate.score,
      total: candidate.total,
      percentage: candidate.percentage,
      examId: candidate.examId,
      examTitle: candidate.examTitle,
      blueprintId: candidate.blueprintId,
      blueprintVersion: candidate.blueprintVersion,
      durationSeconds: candidate.durationSeconds,
      submittedAt: candidate.submittedAt,
    });
  }

  return entries;
}

/**
 * Ensures the leaderboard preserves strict skill-scope separation while
 * admitting BOTH default-weight (Standard) and teacher-defined-weight
 * SIMULACRUM runs within the requested skill scope:
 * - Attempts only qualify for the leaderboard matching their persisted
 *   `provenance.skillScope` (defaulting to `"full"` for legacy rows).
 * - Skill-specific runs (e.g. Listening-only, Reading & Writing-only) are
 *   never mixed into the Full Exam leaderboard, and vice versa.
 * - Both default weights (`generationPolicy: "default"`, legacy runs without
 *   `dropProfile`) and teacher-defined weights (`generationPolicy: "teacher_controlled"`,
 *   including subset allowlists and PRIORITY 3x weights) produce leaderboard-eligible
 *   results within their matching category and skill scope.
 */
export function isLeaderboardCompatibleConfig(
  provenance: unknown,
  expectedSkillScopeOrLegacy?: SkillScope | ReadonlySet<string>,
): boolean {
  const expectedSkillScope: SkillScope = isSkillScope(
    expectedSkillScopeOrLegacy,
  )
    ? expectedSkillScopeOrLegacy
    : "full";

  // Strictly isolate each skill scope so Full Exam, Listening, Reading & Writing,
  // Reading, and Writing leaderboards never mix incompatible attempt formats.
  if (resolveSkillScopeFromProvenance(provenance) !== expectedSkillScope) {
    return false;
  }

  return true;
}

/**
 * Pure row-to-leaderboard projection used by `fetchLeaderboard` and regression tests.
 * - Enforces server-graded, finalized, matching skill-scope eligibility with zero waiting period.
 * - Admits both Standard (default-weight) and Teacher-controlled (weighted) SIMULACRUM runs.
 * - For `range === "week"`, scopes strictly to the active 7-day cycle `[startsAt, endsAt)`.
 *   Previous cycle results remain archived in `exam_results` (visible in `range === "all"`).
 * - Deduplicates by `ranked_student_key` so repeated attempts count only each student's best score.
 */
export function buildLeaderboardEntries(
  rows: readonly RankedLeaderboardRow[],
  options: {
    range?: LeaderboardRange;
    skillScope?: SkillScope;
    now?: number;
    limit?: number;
  } = {},
): LeaderboardEntry[] {
  const range = options.range ?? "week";
  const skillScope = options.skillScope ?? "full";
  const now = options.now ?? Date.now();
  const limit = options.limit ?? LEADERBOARD_SIZE;
  const cycle = range === "week" ? getWeeklyLeaderboardCycle(now) : null;

  const candidates = rows
    .filter((row) => {
      if (row.is_ranked === false) return false;
      if (row.server_graded === false) return false;
      if (row.composition_mode !== undefined && row.composition_mode !== null && row.composition_mode !== "generated") {
        return false;
      }
      if (row.grading_status !== undefined && row.grading_status !== null && row.grading_status !== "finalized") {
        return false;
      }
      if (
        row.pending_manual_count !== undefined &&
        row.pending_manual_count !== null &&
        Number(row.pending_manual_count) > 0
      ) {
        return false;
      }
      if (!isLeaderboardCompatibleConfig(row.provenance, skillScope)) {
        return false;
      }
      if (cycle && (!row.submitted_at || !isTimestampInWeeklyCycle(row.submitted_at, cycle))) {
        return false;
      }
      return true;
    })
    .map((row) => toRankedCandidate(row))
    .filter((candidate): candidate is RankedCandidate => candidate !== null);

  return rankLeaderboardCandidates(selectBestPerIdentity(candidates), limit);
}

/**
 * Top `LEADERBOARD_SIZE` best-per-student Ranked Test results for the active
 * Hub scope (compatible Blueprint + version + matching skill scope) and
 * ranking window.
 *
 * - `range === "week"` scopes to the active fixed 7-day weekly cycle `[startsAt, endsAt)`.
 *   Students appear immediately after their first eligible, graded attempt; when
 *   a new weekly cycle starts, previous cycle attempts remain archived in `exam_results`
 *   (and visible under `range === "all"`), while the weekly leaderboard starts fresh.
 */
export async function fetchLeaderboard(
  filter: LeaderboardFilter,
  range: LeaderboardRange,
  now: number = Date.now(),
  skillScope: SkillScope = "full",
): Promise<LeaderboardEntry[]> {
  const blueprint = await resolveBlueprintForScope(
    filter.category === "school"
      ? {
          category: "school",
          level: "school",
          grade: filter.grade,
          semester: filter.semester,
        }
      : { category: "certificate", level: filter.level },
  );

  // If no compatible Blueprint exists for this Hub scope, no ranked entries exist.
  if (!blueprint) {
    return [];
  }

  // School examinations are strictly Full Exam only; Certificate scopes must
  // match a skill scope supported by the active Blueprint.
  const effectiveSkillScope: SkillScope =
    filter.category === "school" ? "full" : skillScope;
  const supportedScopes = getSupportedSkillScopesForBlueprint(blueprint);
  if (!supportedScopes.includes(effectiveSkillScope)) {
    return [];
  }

  const query = [
    `select=${LEADERBOARD_COLUMNS}`,
    "is_ranked=eq.true",
    "server_graded=eq.true",
    "composition_mode=eq.generated",
    "grading_status=eq.finalized",
    "pending_manual_count=eq.0",
    `blueprint_id=eq.${encodeURIComponent(blueprint.blueprintId)}`,
    `blueprint_version=eq.${blueprint.version}`,
    "order=percentage.desc.nullslast,submitted_at.asc",
    `limit=${FETCH_LIMIT}`,
  ];

  // For non-full skill scopes, push the JSONB provenance filter down to PostgREST
  // so high-volume Full Exam rows never crowd out skill-scoped results.
  // (Legacy Full Exam rows may omit `provenance.skillScope`, so "full" filters in JS.)
  if (effectiveSkillScope !== "full") {
    query.push(
      `provenance->>skillScope=eq.${encodeURIComponent(effectiveSkillScope)}`,
    );
  }

  if (range === "week") {
    const cycle = getWeeklyLeaderboardCycle(now);
    query.push(`submitted_at=gte.${encodeURIComponent(cycle.startsAt)}`);
    query.push(`submitted_at=lt.${encodeURIComponent(cycle.endsAt)}`);
  }

  const rows = await supabaseRequest<RankedLeaderboardRow[]>({
    method: "GET",
    path: `exam_results?${query.join("&")}`,
  });

  return buildLeaderboardEntries(rows ?? [], {
    range,
    skillScope: effectiveSkillScope,
    now,
  });
}
