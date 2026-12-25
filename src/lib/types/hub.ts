/**
 * Shared types for the Hub exam catalog and its leaderboard panel.
 * Safe to import from both server and client code.
 */

/** Time window toggle of the leaderboard panel. */
export type LeaderboardRange = "week" | "all";

/** One ranked leaderboard row; the best attempt of a single student. */
export interface LeaderboardEntry {
  /** 1-based position inside the top 10. */
  rank: number;
  studentName: string;
  studentClass: string | null;
  score: number;
  total: number;
  /** Score as a 0-100 percentage, one decimal at most. */
  percentage: number;
  examId: string;
  examTitle: string | null;
  durationSeconds: number | null;
  submittedAt: string;
}

/** Response of `GET /api/hub/leaderboard`. */
export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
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
