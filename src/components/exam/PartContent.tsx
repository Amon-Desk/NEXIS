"use client";

import type { ReactNode } from "react";
import { numberQuestions, resolvePartLayout } from "@/lib/partLayout";
import type { ExamPart, UserAnswer, UserAnswersMap } from "@/types/exam";
import { resolvePartLayoutRenderer } from "./layouts/registry";

/**
 * The instruction bar lives with the part layouts now; re-exported here so
 * every existing import of it keeps working.
 */
export { PartInstructionBar } from "./layouts/registry";

/**
 * Shared sizing for the running exam shell. The chrome is two fixed rows
 * (48px top bar + 36px part bar = 84px); everything else belongs to the test.
 */

/** Row 1 height class: title, mini audio player, progress, timer, submit. */
export const examTopRowClass = "h-12";

/** Row 2 height class: compact part tabs (36px). */
export const examPartRowClass = "h-9";

/**
 * Root of the running exam. Locking the document height here is what keeps the
 * page from growing a second scrollbar next to the exam body.
 */
export const examShellClass = "flex h-dvh w-full flex-col overflow-hidden";

/**
 * Single scroll container for the exam body. `min-h-0` lets it shrink inside the
 * flex column and `overscroll-contain` stops scroll chaining on Android.
 */
export const examBodyClass =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]";

interface PartContentProps {
  part: ExamPart;
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Part navigation; book-first layouts place it inside the scrolling sheet. */
  footer?: ReactNode;
}

/**
 * Active part, rendered book-first: the layout is declared in the data or
 * inferred from it, so the page stays visible while the student answers. The
 * renderer comes from the Part Layout Registry, and every layout shares the
 * same `.exam-split-grid` columns, so the picture column never jumps when the
 * student switches part.
 */
export default function PartContent({
  part,
  answers,
  onAnswerChange,
  footer,
}: PartContentProps) {
  const layout = resolvePartLayout(part);
  const items = numberQuestions(part.questions);
  const PartLayout = resolvePartLayoutRenderer(layout);

  return (
    <PartLayout
      part={part}
      items={items}
      answers={answers}
      onAnswerChange={onAnswerChange}
      footer={footer}
      ui={part.ui}
    />
  );
}
