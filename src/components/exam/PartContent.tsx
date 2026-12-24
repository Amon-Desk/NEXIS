"use client";

import type { ReactNode } from "react";
import { cardClass } from "@/components/ui/styles";
import { isImageQuestion } from "@/lib/imageScoring";
import { numberQuestions, resolvePartLayout } from "@/lib/partLayout";
import { studentText } from "@/lib/questionText";
import type { ExamPart, UserAnswer, UserAnswersMap } from "@/types/exam";
import AnswerSheet from "./AnswerSheet";
import PairedScenesLayout from "./PairedScenesLayout";
import PartInstructionBar from "./PartInstructionBar";
import QuestionCard from "./QuestionCard";
import SplitMediaLayout from "./SplitMediaLayout";

interface PartContentProps {
  part: ExamPart;
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Part navigation; book-first layouts place it inside the scrolling sheet. */
  footer?: ReactNode;
}

/**
 * Active part, rendered book-first: the layout is declared in the data or
 * inferred from it, so the page stays visible while the student answers.
 */
export default function PartContent({
  part,
  answers,
  onAnswerChange,
  footer,
}: PartContentProps) {
  const layout = resolvePartLayout(part);
  const items = numberQuestions(part.questions);

  if (layout === "split_media_left") {
    return (
      <section
        data-answer-sheet=""
        className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
      >
        <SplitMediaLayout
          part={part}
          items={items}
          answers={answers}
          onAnswerChange={onAnswerChange}
          footer={footer}
        />
      </section>
    );
  }

  if (layout === "paired_scenes") {
    return (
      <section data-answer-sheet="">
        <PairedScenesLayout
          part={part}
          items={items}
          answers={answers}
          onAnswerChange={onAnswerChange}
          footer={footer}
        />
      </section>
    );
  }

  if (layout === "interactive_canvas") {
    return (
      <section data-answer-sheet="" className="space-y-3">
        <PartInstructionBar part={part} />
        {studentText(part.passage) !== "" && (
          <div
            className={`${cardClass} p-3 text-sm whitespace-pre-line text-zinc-200 sm:p-4`}
          >
            {studentText(part.passage)}
          </div>
        )}
        <ul className="space-y-3">
          {items.map(({ question, ordinal }) => (
            <li key={question.id}>
              <QuestionCard
                question={question}
                ordinal={ordinal}
                value={answers[question.id]}
                onChange={(value) => onAnswerChange(question.id, value)}
                fallbackImagePath={part.imagePath}
              />
            </li>
          ))}
        </ul>
        {footer && <div className="pt-1">{footer}</div>}
      </section>
    );
  }

  // Plain question list: compact paper rows inside one sheet card.
  const canvasItems = items.filter(({ question }) => isImageQuestion(question));
  const sheetItems = items.filter(({ question }) => !isImageQuestion(question));

  return (
    <section data-answer-sheet="" className="space-y-3">
      <PartInstructionBar part={part} />
      {canvasItems.length > 0 && (
        <ul className="space-y-3">
          {canvasItems.map(({ question, ordinal }) => (
            <li key={question.id}>
              <QuestionCard
                question={question}
                ordinal={ordinal}
                value={answers[question.id]}
                onChange={(value) => onAnswerChange(question.id, value)}
                fallbackImagePath={part.imagePath}
              />
            </li>
          ))}
        </ul>
      )}
      <AnswerSheet
        part={part}
        items={sheetItems}
        answers={answers}
        onAnswerChange={onAnswerChange}
        showPassage
        footer={footer}
      />
    </section>
  );
}
