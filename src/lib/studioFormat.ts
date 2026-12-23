import type { ExamResultRow } from "@/lib/types/studio";

/** Formatting helpers for the Teacher Studio results table. */

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
});

/** "dd/mm/yyyy hh:mm" in Vietnamese locale, or an em dash for bad input. */
export function formatSubmittedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

/** Human-readable duration such as "2 phút 30 giây". */
export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return minutes > 0 ? `${minutes} phút ${rest} giây` : `${rest} giây`;
}

/** Stored percentage, falling back to score / total when the column is null. */
export function formatPercentage(row: ExamResultRow): string {
  const raw =
    row.percentage ??
    (row.total_questions > 0 ? (row.score / row.total_questions) * 100 : 0);
  return `${Math.round(raw)}%`;
}

/** Case-insensitive match on student name, class and exam title. */
export function matchesQuery(row: ExamResultRow, needle: string): boolean {
  const haystack = [
    row.student_name,
    row.student_class ?? "",
    row.exam_title ?? row.exam_id,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}
