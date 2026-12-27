import type {
  GenerationPolicy,
  SimulacrumAvailabilityState,
  SkillScope,
} from "@/lib/modular/types";

/**
 * Shared types for the Hub exam catalog and its leaderboard panel.
 * Safe to import from both server and client code.
 */

/** Time window toggle of the leaderboard panel. */
export type LeaderboardRange = "week" | "all";

/** One ranked leaderboard row; the best eligible ranked attempt of a student. */
export interface LeaderboardEntry {
  /** 1-based position inside the top 10 (tied scores share the same rank). */
  rank: number;
  studentName: string;
  score: number;
  total: number;
  /** Normalized score as a 0-100 percentage, one decimal at most. */
  percentage: number;
  examId: string;
  examTitle: string | null;
  blueprintId?: string | null;
  blueprintVersion?: number | null;
  /** Informational elapsed time in seconds (not primary ranking criterion). */
  durationSeconds: number | null;
  submittedAt: string;
}

export type ReadinessBlockingCode =
  | "NO_BLUEPRINT"
  | "ADMIN_DISABLED"
  | "INVALID_CONFIGURATION"
  | "PERSISTENCE_UNAVAILABLE"
  | "NO_PUBLISHED_SOURCES"
  | "AWAITING_EXAM_APPROVAL"
  | "TEACHER_ALLOWLIST_EMPTY"
  | "MISSING_BLUEPRINT_SLOTS";

/** Availability and metadata of the Ranked Test for the active Hub scope. */
export interface RankedAvailabilityResponse {
  available: boolean;
  /** Explicit 4-state readiness machine: DISABLED | INVALID_CONFIGURATION | INSUFFICIENT_CONTENT | READY. */
  state?: SimulacrumAvailabilityState;
  /** Exact machine-readable blocking cause when `available === false`. */
  blockingCode?: ReadinessBlockingCode;
  /** Active skill scope evaluated by this response (always "full" for School). */
  skillScope?: SkillScope;
  /** Generation policy evaluated for this readiness check. */
  generationPolicy?: GenerationPolicy;
  /** Supported skill scopes derived from the active blueprint (Certificate only). */
  supportedSkillScopes?: Array<{ id: SkillScope; label: string }>;
  reason?: string;
  missingRequirements?: string[];
  scopeLabel: string;
  blueprint: {
    blueprintId: string;
    version: number;
    title: string;
    category: "certificate" | "school";
    level: string;
    grade: number | null;
    semester: number | null;
    curriculum: string | null;
    durationMin: number;
    questionCount: number;
    enabledForGeneration: boolean;
  } | null;
}

/** Active weekly cycle metadata returned with the leaderboard response. */
export interface LeaderboardCycleMeta {
  cycleId: string;
  startsAt: string;
  endsAt: string;
}

/** Response of `GET /api/hub/leaderboard`. */
export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  /** Skill scope reflected by this leaderboard response (always `"full"` for School). */
  skillScope?: SkillScope;
  /** Active 7-day weekly cycle boundaries (defines the ranking period, not a waiting period). */
  cycle?: LeaderboardCycleMeta;
  /** User-facing Vietnamese message when the scores could not be read. */
  error?: string;
}

/** Best attempt this device remembers for one exam (`localStorage`). */
export interface LocalBestAttempt {
  score: number;
  total: number;
  /** Epoch milliseconds of the attempt. */
  at: number;
}
