"use client";

import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import AudioPlayer from "@/components/exam/AudioPlayer";
import ExamTopBar from "@/components/exam/ExamTopBar";
import { useExamSession } from "@/components/exam/ExamSessionContext";
import { examBodyClass } from "@/components/exam/PartContent";
import { PartTabs } from "@/components/exam/PartNav";
import QuestionNavigator from "@/components/exam/QuestionNavigator";
import { useOverlayBackHandler } from "@/components/exam/useExamNavigationGuard";
import {
  isDualPaneLayout,
  isViewportFittedVisualLayout,
  resolvePartLayout,
} from "@/lib/partLayout";

/**
 * Exam Chrome Registry
 *
 * The chrome is everything around the active part: the top row, the part tabs
 * and the scrolling body. `ActiveExamView` resolves the chrome key from
 * `exam.ui.chrome`, so a custom chrome can be registered here (or by an exam
 * specific module) and selected from JSON without touching core exam logic.
 * Chrome components read the running exam from `useExamSession()`.
 */

export interface ExamChromeProps {
  /** The active part body (`PartContent`), placed in the scrolling body. */
  children: ReactNode;
  /** Part navigation (`PartPager`); book-first layouts place it themselves. */
  footer?: ReactNode;
}

export type ExamChromeComponent = ComponentType<ExamChromeProps>;

/** Chrome used when `exam.ui.chrome` is missing or unrecognised. */
const DEFAULT_CHROME_KEY = "default";

const chromeRegistry = new Map<string, ExamChromeComponent>();

/** Registers (or replaces) the chrome of a `key`. */
export function registerExamChrome(
  key: string,
  chrome: ExamChromeComponent,
): void {
  chromeRegistry.set(key, chrome);
}

/**
 * Chrome of a key; an unknown or missing key falls back to `"default"`, and a
 * registry with no `"default"` entry falls back to a plain scrolling body.
 */
export function resolveExamChrome(key?: string): ExamChromeComponent {
  const requested = key ? chromeRegistry.get(key) : undefined;
  return (
    requested ?? chromeRegistry.get(DEFAULT_CHROME_KEY) ?? PassthroughChrome
  );
}

/** Static wrapper component so callers never create a dynamic component tag during render. */
export function ExamChromeRenderer({
  chromeKey,
  footer,
  children,
}: ExamChromeProps & { chromeKey?: string }) {
  const ChromeComponent = resolveExamChrome(chromeKey) as ComponentType<
    Omit<ExamChromeProps, "children">
  >;
  return createElement(ChromeComponent, { footer }, children);
}

/* -------------------------------------------------------------------------
 * Built-in chrome
 * ---------------------------------------------------------------------- */

/** Plain scrolling body used only when no chrome is registered at all. */
function PassthroughChrome({ children, footer }: ExamChromeProps) {
  return (
    <div className={examBodyClass}>
      <div className="exam-container px-3 py-3 sm:px-6 sm:py-4">
        {children}
        {footer ? <div className="mt-4">{footer}</div> : null}
      </div>
    </div>
  );
}

/**
 * Default chrome: the 48px top bar, the 36px part tab row and one scrolling
 * body that keeps the chrome put while the part scrolls.
 */
function DefaultExamChrome({ children, footer }: ExamChromeProps) {
  const {
    exam,
    part,
    currentPartIndex,
    answers,
    remainingSec,
    answeredCount,
    totalQuestions,
    partProgress,
    flaggedQuestionIds,
    activeQuestionId,
    audioSrc,
    examHasAudio,
    bookFirst,
    onGoToPart,
    onJumpToQuestion,
    onRequestSubmit,
  } = useExamSession();
  const [navOpen, setNavOpen] = useState(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const closeNav = useCallback(() => setNavOpen(false), []);
  useOverlayBackHandler(navOpen, closeNav);

  // Reset scroll position when switching parts so the next part opens at the top.
  useEffect(() => {
    const el = bodyScrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.querySelectorAll<HTMLElement>('[role="region"]').forEach((pane) => {
      pane.scrollTop = 0;
    });
  }, [currentPartIndex]);

  const layout = part ? resolvePartLayout(part) : "question_list";
  const dualPane = part ? isDualPaneLayout(layout, part) : false;
  const fittedVisual = part
    ? isViewportFittedVisualLayout(layout, part)
    : false;

  return (
    <>
      <ExamTopBar
        title={exam.title}
        remainingSec={remainingSec}
        answeredCount={answeredCount}
        totalQuestions={totalQuestions}
        onSubmit={onRequestSubmit}
        audioVisible={Boolean(audioSrc)}
        audio={
          examHasAudio ? (
            <AudioPlayer
              src={audioSrc}
              partStartSec={part?.audioStartSec}
              visible={Boolean(audioSrc)}
            />
          ) : undefined
        }
      />

      <PartTabs
        parts={exam.parts}
        progress={partProgress}
        currentIndex={currentPartIndex}
        onSelect={onGoToPart}
        navOpen={navOpen}
        flaggedCount={flaggedQuestionIds.length}
        onToggleNav={() => setNavOpen((prev) => !prev)}
      />

      <QuestionNavigator
        exam={exam}
        currentPartIndex={currentPartIndex}
        answers={answers}
        flaggedQuestionIds={flaggedQuestionIds}
        activeQuestionId={activeQuestionId}
        onJumpToQuestion={onJumpToQuestion}
        compact
      />

      {navOpen && (
        <div className="relative z-30 shrink-0">
          <div className="absolute inset-x-0 top-0">
            <QuestionNavigator
              exam={exam}
              currentPartIndex={currentPartIndex}
              answers={answers}
              flaggedQuestionIds={flaggedQuestionIds}
              activeQuestionId={activeQuestionId}
              onJumpToQuestion={(partIndex, questionId) => {
                onJumpToQuestion(partIndex, questionId);
                setNavOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Dual-pane and viewport-fitted visual sections both lock the outer body
          to the remaining viewport height so DualPaneLayout owns all resizing
          and independent scrolling on both desktop and mobile portrait. */}
      <div
        ref={bodyScrollRef}
        className={
          dualPane || fittedVisual
            ? "min-h-0 flex-1 overflow-hidden pb-[env(safe-area-inset-bottom)]"
            : examBodyClass
        }
      >
        <div
          className={
            dualPane || fittedVisual
              ? "exam-container flex h-full min-h-0 flex-col px-2.5 py-1.5 sm:px-6 sm:py-2"
              : bookFirst
                ? "exam-container flex flex-col px-3 py-2.5 sm:px-6 sm:py-3 lg:h-full lg:min-h-0"
                : "exam-container px-3 py-2.5 sm:px-6 sm:py-3"
          }
        >
          {children}
          {!bookFirst && footer ? (
            <div className={fittedVisual ? "mt-2 shrink-0" : "mt-4"}>
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

registerExamChrome(DEFAULT_CHROME_KEY, DefaultExamChrome);
