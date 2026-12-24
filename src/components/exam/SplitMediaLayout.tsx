"use client";

import type { ReactNode } from "react";
import type { NumberedQuestion } from "@/lib/partLayout";
import type { ExamPart, UserAnswer, UserAnswersMap } from "@/types/exam";
import AnswerSheet from "./AnswerSheet";
import { BookPagePane, PinnedBookStrip } from "./BookPage";
import PartInstructionBar from "./PartInstructionBar";

interface SplitMediaLayoutProps {
  part: ExamPart;
  items: NumberedQuestion[];
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Part navigation rendered at the bottom of the answer sheet. */
  footer?: ReactNode;
}

/**
 * Book-first split: the page stays on the left (55%) while the answer sheet
 * scrolls on the right (45%). On small screens the page pins to the top and
 * the whole section scrolls as one column.
 */
export default function SplitMediaLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: SplitMediaLayoutProps) {
  return (
    <div className="space-y-2 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-3 lg:space-y-0">
      <PinnedBookStrip
        path={part.imagePath}
        alt={`${part.title} book page`}
        crop={part.imageCrop}
        size={part.imageSize}
        zoomable={part.zoomable}
      />
      <PartInstructionBar part={part} className="lg:shrink-0" />

      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[55fr_45fr] lg:gap-4">
        <div className="hidden lg:block lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          <BookPagePane
            path={part.imagePath}
            alt={`${part.title} book page`}
            crop={part.imageCrop}
            size={part.imageSize}
            zoomable={part.zoomable}
          />
        </div>

        <div className="lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          <AnswerSheet
            part={part}
            items={items}
            answers={answers}
            onAnswerChange={onAnswerChange}
            footer={footer}
            pinnedPaths={part.imagePath ? [part.imagePath] : undefined}
          />
        </div>
      </div>
    </div>
  );
}
