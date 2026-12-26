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
import DualPaneLayout from "./DualPaneLayout";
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

  if (hasReferenceMedia) {
    return (
      <section
        data-answer-sheet=""
        data-spread={isTwoPageSpread ? "true" : undefined}
        className="flex min-h-0 flex-1 flex-col gap-2"
      >
        <PartInstructionBar part={part} className="shrink-0" />

        <DualPaneLayout
          isSpread={isTwoPageSpread}
          initialHorizontalRatio={isTwoPageSpread ? 60 : 52}
          initialVerticalRatio={46}
          primary={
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
          }
          secondary={sheet}
        />
      </section>
    );
  }

  return (
    <section
      data-answer-sheet=""
      className="flex min-h-0 flex-1 flex-col gap-2"
    >
      <PartInstructionBar part={part} className="shrink-0" />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
        {sheet}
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
 * Interactive visual tasks (`image_pin_matching`, `image_color_drop`):
 * viewport-fitted stage on desktop (zero vertical scroll needed at 100% zoom)
 * and upper-scene / lower-controls layout on mobile and tablet.
 */
function InteractiveCanvasLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartLayoutProps) {
  const singleInteractive = items.length === 1;

  return (
    <section
      data-answer-sheet=""
      className={
        singleInteractive
          ? "flex flex-col gap-2 lg:min-h-0 lg:flex-1"
          : "space-y-3"
      }
    >
      <PartInstructionBar part={part} className="shrink-0" />
      {studentText(part.passage) !== "" && (
        <div
          className={`${cardClass} shrink-0 p-3 text-sm whitespace-pre-line text-zinc-200 sm:p-4`}
        >
          {studentText(part.passage)}
        </div>
      )}
      <ul
        className={
          singleInteractive
            ? "flex flex-col lg:min-h-0 lg:flex-1"
            : "space-y-3"
        }
      >
        {items.map(({ question, ordinal }) => (
          <li
            key={question.id}
            className={singleInteractive ? "flex flex-col lg:min-h-0 lg:flex-1" : undefined}
          >
            <QuestionCard
              question={question}
              ordinal={ordinal}
              value={answers[question.id]}
              onChange={(value) => onAnswerChange(question.id, value)}
              fallbackImagePath={part.imagePath}
              fallbackImageSize={part.imageSize}
              flush
            />
          </li>
        ))}
      </ul>
      {footer && <div className="shrink-0 pt-1">{footer}</div>}
    </section>
  );
}

/** Plain question list: dual-pane when a reading passage is present, single column otherwise. */
function QuestionListLayout({
  part,
  items,
  answers,
  onAnswerChange,
  footer,
}: PartLayoutProps) {
  const canvasItems = items.filter(({ question }) => isImageQuestion(question));
  const sheetItems = items.filter(({ question }) => !isImageQuestion(question));
  const passageText = studentText(part.passage);

  if (canvasItems.length === 0 && passageText !== "") {
    return (
      <section
        data-answer-sheet=""
        className="flex min-h-0 flex-1 flex-col gap-2"
      >
        <PartInstructionBar part={part} className="shrink-0" />
        <DualPaneLayout
          initialHorizontalRatio={50}
          initialVerticalRatio={46}
          primaryLabel="Bài đọc"
          primary={
            <article className="border border-hub-border bg-hub-surface p-3.5 text-[length:var(--exam-stem-size,15px)] leading-7 whitespace-pre-line text-[color:var(--exam-text,#EDEFF0)] sm:p-5">
              {passageText}
            </article>
          }
          secondary={
            <AnswerSheet
              part={part}
              items={sheetItems}
              answers={answers}
              onAnswerChange={onAnswerChange}
              showPassage={false}
              footer={footer}
            />
          }
        />
      </section>
    );
  }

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
