"use client";

import { useId, useState, type ReactNode } from "react";
import { cardClass, focusRingClass } from "@/components/ui/styles";
import { isImageQuestion } from "@/lib/imageScoring";
import {
  groupScenes,
  numberQuestions,
  resolvePartLayout,
  type NumberedQuestion,
} from "@/lib/partLayout";
import { studentText } from "@/lib/questionText";
import type { ExamPart, UserAnswer, UserAnswersMap } from "@/types/exam";
import AnswerSheet from "./AnswerSheet";
import { BookPagePane, PinnedBookStrip } from "./BookPage";
import QuestionCard from "./QuestionCard";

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

/** Prompts longer than this start collapsed to keep questions on screen. */
const COLLAPSE_CHARS = 110;

/** One-line instruction bar with a More/Less toggle for long prompts. */
function PartInstructionBar({
  part,
  className,
}: {
  part: Pick<ExamPart, "title" | "instruction">;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const instructionId = useId();
  const instruction = studentText(part.instruction);
  const collapsible = instruction.length > COLLAPSE_CHARS;

  return (
    <div
      className={`rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 ${
        className ?? ""
      }`.trim()}
    >
      <h2 className="flex items-baseline gap-2 text-xs leading-5 text-zinc-300">
        <span className="shrink-0 font-semibold text-zinc-100">
          {part.title}
        </span>
        <span
          id={instructionId}
          className={`min-w-0 flex-1 ${expanded ? "" : "line-clamp-1"}`}
        >
          {instruction}
        </span>
        {collapsible && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={instructionId}
            onClick={() => setExpanded((previous) => !previous)}
            className={`shrink-0 rounded text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 ${focusRingClass}`}
          >
            {expanded ? "Less" : "More"}
          </button>
        )}
      </h2>
    </div>
  );
}

interface PartSectionProps {
  part: ExamPart;
  items: NumberedQuestion[];
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Part navigation rendered at the bottom of the answer sheet. */
  footer?: ReactNode;
}

/**
 * Book-first split: the page stays in the left column of the shared exam grid
 * while the answer sheet scrolls on the right. On small screens the page pins
 * to the top and the whole section scrolls as one column.
 */
function SplitMediaSection({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartSectionProps) {
  const pagePath = part.imagePath;
  const sheet = (
    <AnswerSheet
      part={part}
      items={items}
      answers={answers}
      onAnswerChange={onAnswerChange}
      footer={footer}
      pinnedPaths={pagePath ? [pagePath] : undefined}
    />
  );

  return (
    <div className="space-y-2 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-3 lg:space-y-0">
      <PinnedBookStrip
        path={pagePath}
        alt={`${part.title} book page`}
        crop={part.imageCrop}
        size={part.imageSize}
        zoomable={part.zoomable}
      />
      <PartInstructionBar part={part} className="lg:shrink-0" />

      {pagePath ? (
        /* Shared split grid: page left, answer sheet right, both panes scrolling
           on their own and capped at one screen height. */
        <div className="exam-split-grid lg:min-h-0 lg:flex-1">
          <div className="hidden lg:block lg:max-h-[calc(100dvh-96px)] lg:min-h-0 lg:min-w-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
            <BookPagePane
              path={pagePath}
              alt={`${part.title} book page`}
              crop={part.imageCrop}
              size={part.imageSize}
              zoomable={part.zoomable}
            />
          </div>

          <div className="min-w-0 lg:max-h-[calc(100dvh-96px)] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
            {sheet}
          </div>
        </div>
      ) : (
        /* No section page: every shared page is drawn beside its own rows, so
           the sheet takes the full width instead of a squeezed column. */
        <div className="min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {sheet}
        </div>
      )}
    </div>
  );
}

/**
 * Book-first scenes: every scene picture sits in the left column of the shared
 * exam grid, left of the questions it belongs to. On small screens each scene
 * picture pins above its own answer sheet.
 */
function PairedScenesSection({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartSectionProps) {
  const scenes = groupScenes(items);

  return (
    <div className="space-y-3">
      <PartInstructionBar part={part} />

      {scenes.map((scene, index) => {
        const alt = `Picture for scene ${index + 1}`;
        return (
          <section key={scene.key} className="exam-split-grid">
            <div className="hidden lg:sticky lg:top-2 lg:block">
              <BookPagePane
                path={scene.imagePath}
                alt={alt}
                crop={scene.crop ?? part.imageCrop}
                size={scene.size ?? part.imageSize}
                zoomable={scene.zoomable ?? part.zoomable}
              />
            </div>

            <div className="min-w-0">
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

interface PartContentProps {
  part: ExamPart;
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Part navigation; book-first layouts place it inside the scrolling sheet. */
  footer?: ReactNode;
}

/**
 * Active part, rendered book-first: the layout is declared in the data or
 * inferred from it, so the page stays visible while the student answers. Every
 * layout shares the same `.exam-split-grid` columns, so the picture column
 * never jumps when the student switches part.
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
        <SplitMediaSection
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
        <PairedScenesSection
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
    /* Interactive parts own the full part width: their input draws the shared
       split grid itself, so the picture column lines up with every other part. */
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
                flush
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
