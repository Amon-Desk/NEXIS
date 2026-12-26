"use client";

import {
  useCallback,
  useId,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import AnswerSheet from "@/components/exam/AnswerSheet";
import { BookPagePane, PinnedBookStrip } from "@/components/exam/BookMedia";
import QuestionCard from "@/components/exam/QuestionCard";
import ReferenceSpread, {
  hasStaticTwoPageSpread,
  resolveSpreadMode,
} from "@/components/exam/ReferenceSpread";
import { cardClass, focusRingClass } from "@/components/ui/styles";
import { isImageQuestion } from "@/lib/imageScoring";
import { groupScenes, type NumberedQuestion } from "@/lib/partLayout";
import { studentText } from "@/lib/questionText";
import type {
  ExamPart,
  SectionLayout,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";

/**
 * Part Layout Registry
 *
 * Every exam part is rendered through this registry, so new section layouts
 * can be added under `src/components/exam/layouts/` and registered here
 * without touching core exam logic. Layouts read optional JSON config from
 * `part.ui`. `.exam-split-grid` keeps the picture column left of the answer
 * sheet on every layout.
 */

export interface PartLayoutProps {
  part: ExamPart;
  items: NumberedQuestion[];
  answers: UserAnswersMap;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  /** Part navigation; book-first layouts place it inside the scrolling sheet. */
  footer?: ReactNode;
  /** Part-level custom config from `part.ui`. */
  ui?: Record<string, unknown>;
}

export type PartLayoutComponent = ComponentType<PartLayoutProps>;

/** Prompts longer than this start collapsed to keep questions on screen. */
const COLLAPSE_CHARS = 110;

/** One-line instruction bar with a More/Less toggle for long prompts. */
export function PartInstructionBar({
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
      className={`border border-hub-border bg-hub-surface px-3 py-2 ${
        className ?? ""
      }`.trim()}
    >
      <h2 className="flex items-baseline gap-2.5 text-xs leading-5 text-hub-muted">
        <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider text-hub-accent uppercase">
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
            className={`shrink-0 font-mono text-[11px] font-semibold text-hub-accent hover:underline ${focusRingClass}`}
          >
            {expanded ? "Thu gọn" : "Xem thêm"}
          </button>
        )}
      </h2>
    </div>
  );
}

/**
 * Book-first split: single-page parts keep the page left of the answer sheet,
 * while two-page spreads render both reference pages side-by-side at the top
 * with a compact, accessible answer panel beside (desktop) or below (tablet).
 */
function SplitMediaLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartLayoutProps) {
  const pagePath = part.imagePath;
  const pagePaths = part.imagePaths;
  const hasReferenceMedia =
    Boolean(pagePath) || Boolean(pagePaths && pagePaths.length > 0);
  const spreadMode = resolveSpreadMode(part.ui);
  const staticSpread = hasStaticTwoPageSpread(part);

  const [spreadByPart, setSpreadByPart] = useState<{
    partId: string;
    isSpread: boolean;
  } | null>(null);

  const isTwoPageSpread =
    spreadByPart && spreadByPart.partId === part.id
      ? spreadByPart.isSpread
      : staticSpread;

  const handleSpreadChange = useCallback(
    (next: boolean) => {
      setSpreadByPart((prev) =>
        prev && prev.partId === part.id && prev.isSpread === next
          ? prev
          : { partId: part.id, isSpread: next },
      );
    },
    [part.id],
  );

  const pinnedPaths = [
    ...(pagePath ? [pagePath] : []),
    ...(pagePaths ?? []),
  ];

  const sheet = (
    <AnswerSheet
      part={part}
      items={items}
      answers={answers}
      onAnswerChange={onAnswerChange}
      footer={footer}
      pinnedPaths={pinnedPaths.length > 0 ? pinnedPaths : undefined}
    />
  );

  if (hasReferenceMedia && isTwoPageSpread) {
    return (
      <section
        data-answer-sheet=""
        data-spread="true"
        className="space-y-3"
      >
        <PartInstructionBar part={part} />

        <div className="exam-spread-layout">
          <div className="min-w-0">
            <ReferenceSpread
              key={part.id}
              imagePath={pagePath}
              imagePaths={pagePaths}
              imageSize={part.imageSize}
              alt={`${part.title} reference pages`}
              zoomable={part.zoomable}
              spreadMode={spreadMode}
              onSpreadChange={handleSpreadChange}
            />
          </div>

          <div className="min-w-0 xl:sticky xl:top-2 xl:max-h-[calc(100dvh-116px)] xl:overflow-y-auto xl:overscroll-contain xl:pr-0.5">
            {sheet}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      data-answer-sheet=""
      className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
    >
      <div className="space-y-2 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-3 lg:space-y-0">
        <PinnedBookStrip
          path={pagePath}
          alt={`${part.title} book page`}
          size={part.imageSize}
          zoomable={part.zoomable}
        />
        <PartInstructionBar part={part} className="lg:shrink-0" />

        {hasReferenceMedia ? (
          /* Shared split grid: single page left, answer sheet right, both panes
             scrolling on their own and capped at one screen height. */
          <div className="exam-split-grid lg:min-h-0 lg:flex-1">
            <div className="hidden lg:block lg:max-h-[calc(100dvh-96px)] lg:min-h-0 lg:min-w-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
              <ReferenceSpread
                key={part.id}
                imagePath={pagePath}
                imagePaths={pagePaths}
                imageSize={part.imageSize}
                alt={`${part.title} book page`}
                zoomable={part.zoomable}
                spreadMode={spreadMode}
                onSpreadChange={handleSpreadChange}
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
    </section>
  );
}

/**
 * Book-first scenes: every scene picture sits in the left column of the shared
 * exam grid, left of the questions it belongs to. On small screens each scene
 * picture pins above its own answer sheet.
 */
function PairedScenesLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartLayoutProps) {
  const scenes = groupScenes(items);

  return (
    <section data-answer-sheet="">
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
                  size={scene.size ?? part.imageSize}
                  zoomable={scene.zoomable ?? part.zoomable}
                />
              </div>

              <div className="min-w-0">
                <PinnedBookStrip
                  path={scene.imagePath}
                  alt={alt}
                  size={scene.size ?? part.imageSize}
                  zoomable={scene.zoomable ?? part.zoomable}
                  heightClass="h-[30dvh]"
                />
                <AnswerSheet
                  part={part}
                  items={scene.items}
                  answers={answers}
                  onAnswerChange={onAnswerChange}
                  pinnedPaths={
                    scene.imagePath ? [scene.imagePath] : undefined
                  }
                />
              </div>
            </section>
          );
        })}

        {footer && <div>{footer}</div>}
      </div>
    </section>
  );
}

/**
 * Interactive parts own the full part width: their input draws the shared
 * split grid itself, so the picture column lines up with every other part.
 */
function InteractiveCanvasLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartLayoutProps) {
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

/** Plain question list: compact paper rows inside one sheet card. */
function QuestionListLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartLayoutProps) {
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

/* -------------------------------------------------------------------------
 * Registry
 * ---------------------------------------------------------------------- */

const partLayouts = new Map<string, PartLayoutComponent>();

/** Registers (or replaces) the renderer of a section layout key. */
export function registerPartLayout(
  key: string,
  renderer: PartLayoutComponent,
): void {
  partLayouts.set(key, renderer);
}

/** Layout key used for every unknown or unregistered layout. */
const FALLBACK_LAYOUT = "question_list";

/**
 * Renderer of a section layout. Unknown keys fall back to the plain question
 * list, so a typo in exam JSON never blanks out the part.
 */
export function resolvePartLayoutRenderer(
  layout: SectionLayout,
): PartLayoutComponent {
  return (
    partLayouts.get(layout) ??
    partLayouts.get(FALLBACK_LAYOUT) ??
    QuestionListLayout
  );
}

registerPartLayout("interactive_canvas", InteractiveCanvasLayout);
registerPartLayout("split_media_left", SplitMediaLayout);
registerPartLayout("paired_scenes", PairedScenesLayout);
registerPartLayout("question_list", QuestionListLayout);
