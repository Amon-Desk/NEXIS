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
import { PartPager, PartTabs } from "@/components/exam/PartNav";
import QuestionNavigator from "@/components/exam/QuestionNavigator";
import { useOverlayBackHandler } from "@/components/exam/useExamNavigationGuard";
import { focusRingClass } from "@/components/ui/styles";
import {
  formatPartTabLabel,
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
  const [overviewOpen, setOverviewOpen] = useState(true);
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

      {/* Mobile / tablet portrait chrome stays compact at the top. On desktop
          (lg+), Parts + full Question Overview + Prev/Next live in Column 3 so
          the picture & answer workspace gets maximum vertical height. */}
      <div className="lg:hidden">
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
      </div>

      {/* 3-column desktop workspace: [Col 1: Picture/Stimulus | Col 2: Answers] + [Col 3: Exam Overview Sidebar]. */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Main exam area (Columns 1 & 2 owned by DualPaneLayout / PartContent) */}
        <div
          ref={bodyScrollRef}
          className={
            dualPane || fittedVisual
              ? "min-h-0 min-w-0 flex-1 overflow-hidden pb-[env(safe-area-inset-bottom)]"
              : `${examBodyClass} min-w-0`
          }
        >
          <div
            className={
              dualPane || fittedVisual
                ? "flex h-full min-h-0 w-full flex-col px-2.5 py-1.5 sm:px-4 sm:py-2"
                : bookFirst
                  ? "exam-container flex flex-col px-3 py-2.5 sm:px-4 sm:py-3 lg:h-full lg:min-h-0"
                  : "exam-container px-3 py-2.5 sm:px-4 sm:py-3"
            }
          >
            {children}
            {!bookFirst && footer ? (
              <div className={fittedVisual ? "mt-2 shrink-0 lg:hidden" : "mt-4 lg:hidden"}>
                {footer}
              </div>
            ) : null}
          </div>
        </div>

        {/* Column 3: Persistent Exam Overview Sidebar (desktop lg+) */}
        <aside
          aria-label="Exam overview"
          className={`hidden shrink-0 flex-col border-l border-hub-border bg-hub-surface/95 lg:flex ${
            overviewOpen ? "w-[228px] xl:w-[248px]" : "w-10"
          }`}
        >
          {overviewOpen ? (
            <>
              <div className="shrink-0 border-b border-hub-border px-2.5 py-2">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOverviewOpen(false)}
                      aria-expanded={true}
                      aria-label="Thu gọn tổng quan bài thi"
                      title="Thu gọn tổng quan bài thi"
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-hub-border bg-hub-bg text-hub-muted transition-colors hover:border-hub-accent/60 hover:text-hub-accent ${focusRingClass}`}
                    >
                      <SidebarChevronIcon direction="right" />
                    </button>
                    <span className="truncate font-sans text-[11px] font-semibold tracking-[0.06em] text-hub-text uppercase">
                      Tổng quan bài thi
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-hub-accent tabular-nums">
                    {answeredCount}/{totalQuestions}
                  </span>
                </div>
                {flaggedQuestionIds.length > 0 && (
                  <p className="mt-1 pl-7.5 font-sans text-[10px] font-medium text-amber-300">
                    {flaggedQuestionIds.length} câu đang gắn cờ
                  </p>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="space-y-2 border-b border-hub-border p-2.5">
                  <p className="font-sans text-[10px] font-semibold tracking-[0.06em] text-hub-muted uppercase">
                    Parts
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {exam.parts.map((p, idx) => {
                      const prog = partProgress[idx] ?? { answered: 0, total: 0 };
                      const isActive = idx === currentPartIndex;
                      const isComplete = prog.total > 0 && prog.answered >= prog.total;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onGoToPart(idx)}
                          aria-current={isActive ? "step" : undefined}
                          className={`flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-left font-sans text-[11px] transition-colors ${
                            isActive
                              ? "border-hub-accent bg-hub-accent font-semibold text-hub-accent-fg"
                              : isComplete
                                ? "border-hub-accent/45 bg-hub-accent/12 text-hub-accent hover:border-hub-accent"
                                : "border-hub-border bg-hub-bg text-hub-muted hover:border-hub-muted/60 hover:text-hub-text"
                          }`}
                        >
                          <span className="truncate">
                            {formatPartTabLabel(p, `Part ${idx + 1}`)}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-90">
                            {prog.answered}/{prog.total}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-2.5">
                  <QuestionNavigator
                    exam={exam}
                    currentPartIndex={currentPartIndex}
                    answers={answers}
                    flaggedQuestionIds={flaggedQuestionIds}
                    activeQuestionId={activeQuestionId}
                    onJumpToQuestion={onJumpToQuestion}
                    embedded
                  />
                </div>
              </div>

              <div className="shrink-0 border-t border-hub-border p-2.5">
                <PartPager
                  parts={exam.parts}
                  currentIndex={currentPartIndex}
                  onSelect={onGoToPart}
                />
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setOverviewOpen(true)}
              aria-expanded={false}
              aria-label="Mở tổng quan bài thi"
              title="Mở tổng quan bài thi"
              className={`flex h-full w-full flex-col items-center gap-3 px-1 py-2.5 text-hub-muted transition-colors hover:bg-hub-bg/60 hover:text-hub-accent ${focusRingClass}`}
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-hub-border bg-hub-bg">
                <SidebarChevronIcon direction="left" />
              </span>
              <span className="font-mono text-[10px] font-semibold text-hub-accent tabular-nums [writing-mode:vertical-rl]">
                {answeredCount}/{totalQuestions}
              </span>
              {flaggedQuestionIds.length > 0 && (
                <span
                  aria-label={`${flaggedQuestionIds.length} câu đang gắn cờ`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-amber-400 px-1 font-mono text-[10px] font-bold text-zinc-950 tabular-nums"
                >
                  {flaggedQuestionIds.length}
                </span>
              )}
              <span className="mt-1 font-sans text-[10px] font-semibold tracking-[0.12em] uppercase [writing-mode:vertical-rl]">
                Tổng quan
              </span>
            </button>
          )}
        </aside>
      </div>
    </>
  );
}

function SidebarChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-3.5 w-3.5"
    >
      {direction === "right" ? (
        <path
          d="M6 3.5L10.5 8L6 12.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M10 3.5L5.5 8L10 12.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

registerExamChrome(DEFAULT_CHROME_KEY, DefaultExamChrome);
