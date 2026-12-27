/**
 * Deterministic 7-day weekly cycle for the SIMULACRUM Leaderboard.
 *
 * - Each weekly cycle runs Monday 00:00:00.000 UTC -> next Monday 00:00:00.000 UTC.
 * - The 7-day cycle defines the active ranking period, NEVER an eligibility
 *   waiting period: eligible, graded attempts within `[startsAt, endsAt)` appear
 *   on the active weekly leaderboard immediately.
 * - When a new cycle begins (`now >= endsAt`), previous cycle results remain
 *   permanently archived in `exam_results` (visible in All Time & STUDIO history)
 *   while the active weekly leaderboard starts fresh.
 */

export const WEEKLY_CYCLE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKLY_CYCLE_MS = WEEKLY_CYCLE_DAYS * DAY_MS;

export interface LeaderboardCycle {
  /** Stable ISO-week identifier, e.g. "2026-W52". */
  cycleId: string;
  /** Inclusive start of the active 7-day ranking period (ISO-8601 UTC). */
  startsAt: string;
  /** Exclusive end / next weekly reset boundary (ISO-8601 UTC). */
  endsAt: string;
  /** Epoch milliseconds for `startsAt`. */
  startsAtMs: number;
  /** Epoch milliseconds for `endsAt`. */
  endsAtMs: number;
  /** Milliseconds remaining until the next weekly cycle rollover (>= 0). */
  remainingMs: number;
}

/** Formats an ISO-8601 week identifier (YYYY-Www) for a UTC Monday start date. */
function formatIsoWeekId(mondayUtcMs: number): string {
  // ISO week year is determined by the Thursday of the same week.
  const thursday = new Date(mondayUtcMs + 3 * DAY_MS);
  const isoYear = thursday.getUTCFullYear();
  const jan4 = Date.UTC(isoYear, 0, 4);
  const jan4Day = (new Date(jan4).getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const week1Monday = jan4 - jan4Day * DAY_MS;
  const weekNumber = Math.floor((mondayUtcMs - week1Monday) / WEEKLY_CYCLE_MS) + 1;
  return `${isoYear}-W${String(weekNumber).padStart(2, "0")}`;
}

/**
 * Returns the active 7-day weekly leaderboard cycle containing `nowMs`.
 * Cycle boundaries are aligned to Monday 00:00:00.000 UTC.
 */
export function getWeeklyLeaderboardCycle(
  nowMs: number = Date.now(),
): LeaderboardCycle {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const date = new Date(safeNow);
  const utcDayMondayZero = (date.getUTCDay() + 6) % 7; // Mon=0, ..., Sun=6
  const startOfUtcDayMs = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  const startsAtMs = startOfUtcDayMs - utcDayMondayZero * DAY_MS;
  const endsAtMs = startsAtMs + WEEKLY_CYCLE_MS;

  return {
    cycleId: formatIsoWeekId(startsAtMs),
    startsAt: new Date(startsAtMs).toISOString(),
    endsAt: new Date(endsAtMs).toISOString(),
    startsAtMs,
    endsAtMs,
    remainingMs: Math.max(0, endsAtMs - safeNow),
  };
}

/** True when `submittedAt` falls inside the half-open cycle `[startsAtMs, endsAtMs)`. */
export function isTimestampInWeeklyCycle(
  submittedAt: string,
  cycle: Pick<LeaderboardCycle, "startsAtMs" | "endsAtMs">,
): boolean {
  const ts = Date.parse(submittedAt);
  if (!Number.isFinite(ts)) return false;
  return ts >= cycle.startsAtMs && ts < cycle.endsAtMs;
}

/** Formats remaining milliseconds until weekly reset in concise EN or VI copy. */
export function formatCycleCountdown(
  remainingMs: number,
  locale: "en" | "vi",
): string {
  const safeMs = Math.max(0, remainingMs);
  const totalMinutes = Math.floor(safeMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return locale === "vi"
      ? `${days} ngày ${hours} giờ`
      : `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return locale === "vi"
      ? `${hours} giờ ${minutes} phút`
      : `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return locale === "vi" ? `${minutes} phút` : `${minutes}m`;
  }
  return locale === "vi" ? "< 1 phút" : "< 1m";
}
