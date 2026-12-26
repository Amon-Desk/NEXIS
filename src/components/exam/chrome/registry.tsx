"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import AudioPlayer from "@/components/exam/AudioPlayer";
import ExamTopBar from "@/components/exam/ExamTopBar";
import { useExamSession } from "@/components/exam/ExamSessionContext";
import { examBodyClass } from "@/components/exam/PartContent";
import { PartTabs } from "@/components/exam/PartNav";
import QuestionNavigator from "@/components/exam/QuestionNavigator";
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
            <AudioPlayer src={audioSrc} partStartSec={part?.audioStartSec} />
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

      {navOpen && (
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
      )}

      {/* Dual-pane sections own independent pane scrolling; interactive visual
          tasks lock to the remaining viewport height on desktop so the entire
          picture fits without vertical scrolling while mobile flows cleanly. */}
      <div
        className={
          dualPane
            ? "min-h-0 flex-1 overflow-hidden pb-[env(safe-area-inset-bottom)]"
            : fittedVisual
              ? "min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] lg:overflow-hidden"
              : examBodyClass
        }
      >
        <div
          className={
            dualPane
              ? "exam-container flex h-full min-h-0 flex-col px-2.5 py-2 sm:px-6 sm:py-3"
              : fittedVisual
                ? "exam-container flex flex-col px-2.5 py-2 sm:px-6 sm:py-3 lg:h-full lg:min-h-0"
                : bookFirst
                  ? "exam-container flex flex-col px-3 py-3 sm:px-6 sm:py-4 lg:h-full lg:min-h-0"
                  : "exam-container px-3 py-3 sm:px-6 sm:py-4"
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
