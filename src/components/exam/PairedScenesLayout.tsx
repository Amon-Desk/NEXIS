"use client";

import type { ReactNode } from "react";
import { groupScenes, type NumberedQuestion } from "@/lib/partLayout";
import type { ExamPart, UserAnswer, UserAnswersMap } from "@/types/exam";
import AnswerSheet from "./AnswerSheet";
import { BookPagePane, PinnedBookStrip } from "./BookPage";
import PartInstructionBar from "./PartInstructionBar";

interface PairedScenesLayoutProps {
  part: ExamPart;
  items: NumberedQuestion[];
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  footer?: ReactNode;
}

/**
 * Book-first scenes: every scene picture sits left of the questions it belongs
 * to. On small screens each scene picture pins above its own answer sheet.
 */
export default function PairedScenesLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PairedScenesLayoutProps) {
  const scenes = groupScenes(items);

  return (
    <div className="space-y-3">
      <PartInstructionBar part={part} />

      {scenes.map((scene, index) => {
        const alt = `Picture for scene ${index + 1}`;
        return (
          <section
            key={scene.key}
            className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-3"
          >
            <div className="hidden lg:sticky lg:top-2 lg:block">
              <BookPagePane
                path={scene.imagePath}
                alt={alt}
                crop={scene.crop ?? part.imageCrop}
                size={scene.size ?? part.imageSize}
                zoomable={scene.zoomable ?? part.zoomable}
              />
            </div>

            <div>
              <PinnedBookStrip
                path={scene.imagePath}
                alt={alt}
                crop={scene.crop ?? part.imageCrop}
                size={scene.size ?? part.imageSize}
                zoomable={scene.zoomable ?? part.zoomable}
                heightClass="h-[30dvh]"
              />
              <AnswerSheet
                part={part}
                items={scene.items}
                answers={answers}
                onAnswerChange={onAnswerChange}
                pinnedPaths={scene.imagePath ? [scene.imagePath] : undefined}
              />
            </div>
          </section>
        );
      })}

      {footer && <div>{footer}</div>}
    </div>
  );
}
