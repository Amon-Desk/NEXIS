import type { CertificateLevelId } from "@/types/exam";

/**
 * `exam_results` stores no level column, so Hub and Studio derive the
 * certificate level of a result from its exam id/title when catalog metadata
 * is not available. Results that match nothing are excluded.
 */

const LEVEL_PREFIXES: readonly (readonly [string, CertificateLevelId])[] = [
  ["sta-", "starters"],
  ["st-", "starters"],
  ["mov-", "movers"],
  ["mv-", "movers"],
  ["fly-", "flyers"],
  ["fl-", "flyers"],
  ["ket-", "ket"],
  ["ket1-", "ket"],
  ["pet-", "pet"],
  ["pet6-", "pet"],
  ["ielts-", "ielts"],
  ["ie19-", "ielts"],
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

/** Derives the certificate level of a stored result; null when nothing matches. */
export function detectExamLevel(
  examId: string,
  examTitle: string | null,
): CertificateLevelId | null {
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
