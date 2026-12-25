import type { LevelId } from "@/types/exam";

/**
 * `exam_results` stores no level column, so the Hub derives the level of a
 * result from its exam id (`data/exams/<level>/<id>.json` convention: `st-01`
 * is Starters, `mv-01` Movers...) and falls back to keywords in the id/title.
 * Results that match nothing are left out of every level's leaderboard.
 */

const LEVEL_PREFIXES: readonly (readonly [string, LevelId])[] = [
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

const LEVEL_KEYWORDS: readonly (readonly [string, LevelId])[] = [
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

/** Derives the level of a stored result; null when nothing matches. */
export function detectExamLevel(
  examId: string,
  examTitle: string | null,
): LevelId | null {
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
