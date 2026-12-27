import { resolveExamCategory } from "@/lib/category";
import { resolveSkillScopeFromProvenance } from "@/lib/modular/skillScopes";
import {
  loadQuestionBankRegistry,
  resolveBlueprintForScope,
} from "@/lib/server/modularRuntime";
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
const WEEK_DAYS = 7;

export type LeaderboardFilter =
  | { category: "certificate"; level: CertificateLevelId }
  | { category: "school"; grade: SchoolGrade; semester: SchoolSemester };

interface RankedLeaderboardRow {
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
 * Ensures the public cross-teacher leaderboard never mixes incompatible
 * generation configurations:
 * - Legacy global-pool ranked runs (no `dropProfile` in provenance) remain eligible.
 * - Teacher-Directed Runs with a `dropProfile` are eligible for the shared
 *   public leaderboard ONLY when every eligible published source in the scope
 *   is enabled with uniform ON (weight 1) weighting — never when restricted to
 *   a teacher subset or skewed with PRIORITY (3x) weights.
 */
export function isLeaderboardCompatibleConfig(
  provenance: unknown,
  eligibleSourceKeys: ReadonlySet<string>,
): boolean {
  // Never mix skill-specific Runs (e.g. Listening-only) into the Full Test leaderboard.
  if (resolveSkillScopeFromProvenance(provenance) !== "full") {
    return false;
  }

  if (!provenance || typeof provenance !== "object") return true;
  const prov = provenance as {
    generationPolicy?: unknown;
    dropProfile?: unknown;
  };
  // Default-weight Teacher-Reported Runs and Anonymous Runs qualify for the shared leaderboard.
  if (prov.generationPolicy === "default" && !prov.dropProfile) {
    return true;
  }
  const dropProfile = prov.dropProfile;
  if (!dropProfile || typeof dropProfile !== "object") {
    return prov.generationPolicy !== "teacher_controlled";
  }

  const rawWeights = (dropProfile as { sourceWeights?: unknown }).sourceWeights;
  if (!rawWeights || typeof rawWeights !== "object" || Array.isArray(rawWeights)) {
    return false;
  }

  if (eligibleSourceKeys.size === 0) return false;
  const weights = rawWeights as Record<string, unknown>;
  for (const key of eligibleSourceKeys) {
    if (weights[key] !== 1) return false;
  }
  return true;
}

/**
 * Top `LEADERBOARD_SIZE` best-per-student Ranked Test results for the active
 * Hub scope (compatible Blueprint + version + compatible full-pool config)
 * and ranking window.
 */
export async function fetchLeaderboard(
  filter: LeaderboardFilter,
  range: LeaderboardRange,
  now: number = Date.now(),
): Promise<LeaderboardEntry[]> {
  const [blueprint, registry] = await Promise.all([
    resolveBlueprintForScope(
      filter.category === "school"
        ? {
            category: "school",
            level: "school",
            grade: filter.grade,
            semester: filter.semester,
          }
        : { category: "certificate", level: filter.level },
    ),
    loadQuestionBankRegistry({ publishedOnly: true }),
  ]);

  // If no compatible Blueprint exists for this Hub scope, no ranked entries exist.
  if (!blueprint) {
    return [];
  }

  const eligibleSourceKeys = new Set<string>();
  for (const [sourceKey, entry] of registry.sourceExams.entries()) {
    const cat = resolveExamCategory(entry.exam);
    if (cat !== filter.category) continue;
    if (filter.category === "school") {
      if (
        entry.exam.grade === filter.grade &&
        entry.exam.semester === filter.semester
      ) {
        eligibleSourceKeys.add(sourceKey);
      }
    } else if (entry.exam.level === filter.level) {
      eligibleSourceKeys.add(sourceKey);
    }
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

  if (range === "week") {
    const since = new Date(now - WEEK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    query.push(`submitted_at=gte.${encodeURIComponent(since)}`);
  }

  const rows = await supabaseRequest<RankedLeaderboardRow[]>({
    method: "GET",
    path: `exam_results?${query.join("&")}`,
  });

  const candidates = (rows ?? [])
    .filter((row) =>
      isLeaderboardCompatibleConfig(row.provenance, eligibleSourceKeys),
    )
    .map((row) => toRankedCandidate(row))
    .filter((candidate): candidate is RankedCandidate => candidate !== null);

  return rankLeaderboardCandidates(selectBestPerIdentity(candidates));
}
