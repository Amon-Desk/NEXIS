/** Formatting helpers shared by the Hub catalog and its leaderboard panel. */

/** Two-digit zero padding for counts and ranks, e.g. `3` -> `03`. */
export function pad2(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).padStart(2, "0");
}

/** Exam code shown on cards and leaderboard rows, e.g. `st-01` -> `ST-01`. */
export function examCode(examId: string): string {
  return examId.trim().toUpperCase();
}

/** A duration in seconds as `mm:ss`; an em dash when the value is missing. */
export function formatClock(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${pad2(minutes)}:${pad2(rest)}`;
}

/** Submission timestamp as `dd/mm` in the reader's timezone; `—` if invalid. */
export function formatDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
}
