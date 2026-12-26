/** Text helpers shared by the book-first answer rows. */

const SCRAMBLE_RE = /letters\s*\(([^)]+)\)/i;
const WORD_BANK_LINE = /^\s*(?:word\s*(?:box|bank)|khung\s*từ)[^:\n]*:\s*(.+)$/i;
const GAP_PREFIX_RE = /^\s*gap\s*\((\d+)\)\s*:\s*/i;
const NUMBER_PREFIX_RE = /^\s*\d+\s*[.)]\s*/;
const TRAILING_GAP_RE = /\s*_{2,}\s*$/;
const REDUNDANT_PROMPT_RE = /^(?:(?:question|câu|q)\s*)?\d+\s*[.:)]?$/i;

/** Escapes a literal string so it can be embedded in `new RegExp`. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Removes book numbering and trailing blanks the row already shows. */
export function cleanStem(prompt: string): string {
  return studentText(
    prompt
      .replace(GAP_PREFIX_RE, "")
      .replace(NUMBER_PREFIX_RE, "")
      .replace(TRAILING_GAP_RE, "")
      .trim(),
  );
}

/**
 * True when a prompt carries no assessment content beyond a redundant number
 * label (e.g. "Question 1", "Q2", "Câu 3", or blank), so compact short-answer
 * rows can omit the duplicate label while keeping the question number badge.
 */
export function isRedundantPrompt(prompt: string): boolean {
  const cleaned = cleanStem(prompt).trim();
  if (!cleaned) return true;
  return REDUNDANT_PROMPT_RE.test(cleaned);
}

/** Diacritics that only Vietnamese support copy uses. */
const VIETNAMESE_CHAR_RE = /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđĐ]/;

/**
 * True when the text carries enough Vietnamese diacritics to be support copy
 * written for teachers rather than English exam content.
 */
export function isVietnameseText(value: string): boolean {
  const compact = value.replace(/\s+/g, "");
  if (!compact) return false;
  const marks = compact.match(new RegExp(VIETNAMESE_CHAR_RE.source, "g"));
  return (marks?.length ?? 0) * 20 >= compact.length;
}

/**
 * Student-facing text: Vietnamese support copy in legacy exam data is dropped
 * instead of being shown inside the English paper.
 */
export function studentText(value: string | undefined): string {
  if (!value) return "";
  return isVietnameseText(value) ? "" : value;
}

/** Scrambled letter tiles of prompts like "1. Letters (e, r, a, p): ______". */
export function scrambleTiles(prompt: string): string[] | null {
  const match = SCRAMBLE_RE.exec(prompt);
  if (!match) return null;
  const tiles = match[1]
    .split(/[\s,]+/)
    .map((tile) => tile.trim())
    .filter(Boolean);
  return tiles.length > 0 ? tiles : null;
}

/** Stem of a scramble prompt without the letter list the tiles replace. */
export function scrambleStem(prompt: string): string {
  return studentText(
    prompt
      .replace(SCRAMBLE_RE, "")
      .replace(NUMBER_PREFIX_RE, "")
      .replace(/[:：]\s*_{0,}\s*$/, "")
      .replace(TRAILING_GAP_RE, "")
      .trim(),
  );
}

/** Gap number announced in a cloze prompt ("Gap (1): ...") or the ordinal. */
export function clozeGapNumber(prompt: string, ordinal: number): number {
  const match = GAP_PREFIX_RE.exec(prompt);
  return match ? Number(match[1]) : ordinal;
}

/**
 * Splits a "Word box: a - b - c" line off a passage. The remaining body is the
 * story that carries the numbered gaps.
 */
export function extractWordBank(passage: string): {
  body: string;
  bank: string[];
} {
  let bank: string[] = [];
  const lines = passage.split(/\r?\n/).filter((line) => {
    const match = WORD_BANK_LINE.exec(line);
    if (!match) return true;
    bank = match[1]
      .split(/\s+[-–—•]\s+|,\s*/)
      .map((word) => word.trim())
      .filter(Boolean);
    return false;
  });
  const body = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { body, bank };
}
