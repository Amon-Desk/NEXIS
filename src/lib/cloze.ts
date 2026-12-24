import {
  clozeGapNumber,
  escapeRegExp,
  extractWordBank,
  isVietnameseText,
  studentText,
} from "@/lib/questionText";
import type { NumberedQuestion } from "@/lib/partLayout";
import type { ExamPart } from "@/types/exam";

/** One answerable gap of an inline cloze passage. */
export interface ClozeGap {
  number: number;
  item: NumberedQuestion;
}

export interface ClozePlan {
  /** Passage text without the word-box line. */
  body: string;
  /** Word box entries; empty when the passage has none. */
  bank: string[];
  /** Gap number -> question that answers it. */
  gaps: Map<number, ClozeGap>;
}

/**
 * Builds the inline-cloze plan of a section: a passage carrying numbered gaps
 * plus the fill-in questions those gaps belong to. Returns null when no gap
 * matches a question, so the sheet falls back to plain rows.
 */
export function planCloze(
  part: ExamPart,
  items: NumberedQuestion[],
): ClozePlan | null {
  if (!part.passage) return null;
  const { body, bank } = extractWordBank(part.passage);
  // Vietnamese passages are teacher notes; never show them to the student.
  if (!body || isVietnameseText(body)) return null;
  const found = new Map<number, ClozeGap>();
  for (const item of items) {
    if (item.question.type !== "fill_blank") continue;
    const number = clozeGapNumber(item.question.prompt, item.ordinal);
    found.set(number, { number, item });
  }
  const gaps = new Map<number, ClozeGap>();
  for (const [number, gap] of found) {
    if (new RegExp(`\\(${escapeRegExp(String(number))}\\)`).test(body)) {
      gaps.set(number, gap);
    }
  }
  if (gaps.size === 0) return null;
  return { body, bank: bank.filter((word) => studentText(word) !== ""), gaps };
}
