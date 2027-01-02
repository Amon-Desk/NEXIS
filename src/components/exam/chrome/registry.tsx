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
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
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
  const { t } = useLocale();
  const [navOpen, setNavOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const closeOverview = useCallback(() => setOverviewOpen(false), []);
  useOverlayBackHandler(navOpen, closeNav);
  useOverlayBackHandler(overviewOpen, closeOverview);

  useEffect(() => {
    if (!overviewOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOverviewOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overviewOpen]);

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

      {/* Full-width desktop workspace: 100% horizontal space for Exam Paper + OMR Answer Sheet */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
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
                ? "flex h-full min-h-0 w-full flex-col px-3 py-2 sm:px-5 sm:py-2.5"
                : bookFirst
                  ? "exam-container flex flex-col px-3 py-2.5 sm:px-5 sm:py-3 lg:h-full lg:min-h-0"
                  : "exam-container px-3 py-2.5 sm:px-5 sm:py-3"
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
      </div>

      {/* Industry-standard Desktop Bottom Dock (Inspera / Bluebook / YouPass):
          [Part Switcher] | [Current Part Questions] | [Overview + Prev / Next] */}
      <footer
        aria-label="Điều hướng bài thi"
        className="hidden h-14 shrink-0 border-t border-hub-border bg-hub-bg/95 backdrop-blur-md lg:flex"
      >
        <div className="exam-container flex w-full items-center justify-between gap-3 px-5">
          {/* Left: Current Part switcher button (opens full Overview Drawer) */}
          <button
            type="button"
            aria-expanded={overviewOpen}
            onClick={() => setOverviewOpen((prev) => !prev)}
            title="Chuyển phần thi hoặc xem toàn bộ câu hỏi"
            className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3 font-sans text-xs font-semibold transition-colors active:translate-y-px ${focusRingClass} ${
              overviewOpen
                ? "border-hub-accent bg-hub-accent/15 text-hub-accent"
                : "border-hub-border bg-hub-surface text-hub-text hover:border-hub-accent/60 hover:bg-hub-surface-hover"
            }`}
          >
            <GridMenuIcon />
            <span className="max-w-[140px] truncate">
              {part
                ? formatPartTabLabel(part, t.examChrome.partLabel(currentPartIndex))
                : t.examChrome.partLabel(currentPartIndex)}
            </span>
            <span className="rounded-md bg-hub-bg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-hub-accent tabular-nums">
              {(partProgress[currentPartIndex]?.answered ?? 0)}/
              {(partProgress[currentPartIndex]?.total ?? 0)}
            </span>
            <ChevronUpIcon open={overviewOpen} />
          </button>

          {/* Center: Current part's question strip */}
          <QuestionNavigator
            exam={exam}
            currentPartIndex={currentPartIndex}
            answers={answers}
            flaggedQuestionIds={flaggedQuestionIds}
            activeQuestionId={activeQuestionId}
            onJumpToQuestion={onJumpToQuestion}
            dock
          />

          {/* Right: Overview badge + symmetrical Prev / Next buttons */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-expanded={overviewOpen}
              onClick={() => setOverviewOpen((prev) => !prev)}
              title="Mở bảng tổng quan toàn bộ bài thi"
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3 font-sans text-xs font-medium transition-colors active:translate-y-px ${focusRingClass} ${
                overviewOpen
                  ? "border-hub-accent bg-hub-accent/15 text-hub-accent"
                  : "border-hub-border bg-hub-surface text-hub-muted hover:border-hub-accent/60 hover:text-hub-text"
              }`}
            >
              <span>Tổng quan</span>
              <span className="font-mono text-[11px] font-semibold text-hub-text tabular-nums">
                {answeredCount}/{totalQuestions}
              </span>
              {flaggedQuestionIds.length > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 font-mono text-[10px] font-bold text-zinc-950 tabular-nums">
                  {flaggedQuestionIds.length}
                </span>
              )}
            </button>

            <div className="mx-0.5 h-5 w-px bg-hub-border/80" aria-hidden="true" />

            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="left"
              disabled={currentPartIndex <= 0}
              onClick={() => onGoToPart(currentPartIndex - 1)}
              className="!min-h-0 h-9 rounded-xl px-3.5"
            >
              {t.examChrome.previousPart}
            </SlideButton>

            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="right"
              disabled={currentPartIndex >= Math.max(0, exam.parts.length - 1)}
              onClick={() => onGoToPart(currentPartIndex + 1)}
              className="!min-h-0 h-9 rounded-xl px-3.5"
            >
              {t.examChrome.nextPart}
            </SlideButton>
          </div>
        </div>
      </footer>

      {/* Slide-over Overview Drawer (desktop lg+): zero permanent width theft,
          full 1-click access to all Parts + all Questions when needed */}
      {overviewOpen && (
        <div
          className="fixed inset-0 z-40 hidden justify-end lg:flex"
          role="dialog"
          aria-modal="true"
          aria-label="Tổng quan bài thi"
        >
          <button
            type="button"
            aria-label="Đóng tổng quan bài thi"
            onClick={closeOverview}
            className="flex-1 cursor-default bg-black/35 backdrop-blur-[1px]"
          />

          <aside className="flex h-full w-[380px] max-w-[90vw] flex-col border-l border-hub-border bg-hub-surface shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hub-border px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="font-sans text-xs font-bold tracking-[0.06em] text-hub-text uppercase">
                  Tổng quan bài thi
                </span>
                <span className="rounded-lg bg-hub-accent/15 px-2 py-0.5 font-mono text-xs font-bold text-hub-accent tabular-nums">
                  {answeredCount}/{totalQuestions}
                </span>
              </div>
              <button
                type="button"
                onClick={closeOverview}
                aria-label="Đóng tổng quan"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-hub-border bg-hub-bg text-hub-muted transition-colors hover:border-hub-accent hover:text-hub-text ${focusRingClass}`}
              >
                <CloseIcon />
              </button>
            </div>

            {flaggedQuestionIds.length > 0 && (
              <div className="shrink-0 border-b border-hub-border/70 bg-amber-400/10 px-4 py-2 font-sans text-xs font-medium text-amber-400">
                {flaggedQuestionIds.length} câu đang gắn cờ cần xem lại
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div className="space-y-2.5 border-b border-hub-border p-4">
                <p className="font-sans text-[11px] font-semibold tracking-[0.06em] text-hub-muted uppercase">
                  Phần thi
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {exam.parts.map((p, idx) => {
                    const prog = partProgress[idx] ?? { answered: 0, total: 0 };
                    const isActive = idx === currentPartIndex;
                    const isComplete = prog.total > 0 && prog.answered >= prog.total;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onGoToPart(idx);
                          closeOverview();
                        }}
                        aria-current={isActive ? "step" : undefined}
                        className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2 text-left font-sans text-xs transition-all active:translate-y-px ${focusRingClass} ${
                          isActive
                            ? "border-hub-accent bg-hub-accent font-semibold text-hub-accent-fg shadow-xs"
                            : isComplete
                              ? "border-hub-accent/50 bg-hub-accent/15 text-hub-accent hover:border-hub-accent"
                              : "border-hub-border/90 bg-hub-bg text-hub-text/85 hover:border-hub-accent/60 hover:bg-hub-surface-hover hover:text-hub-text"
                        }`}
                      >
                        <span className="truncate">
                          {formatPartTabLabel(p, `Part ${idx + 1}`)}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-85">
                          {prog.answered}/{prog.total}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4">
                <QuestionNavigator
                  exam={exam}
                  currentPartIndex={currentPartIndex}
                  answers={answers}
                  flaggedQuestionIds={flaggedQuestionIds}
                  activeQuestionId={activeQuestionId}
                  onJumpToQuestion={(partIndex, questionId) => {
                    onJumpToQuestion(partIndex, questionId);
                    closeOverview();
                  }}
                  embedded
                />
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

function GridMenuIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="currentColor"
      className="h-3.5 w-3.5 shrink-0 opacity-85"
    >
      <rect x="2" y="2" width="4.5" height="4.5" rx="1" />
      <rect x="9.5" y="2" width="4.5" height="4.5" rx="1" />
      <rect x="2" y="9.5" width="4.5" height="4.5" rx="1" />
      <rect x="9.5" y="9.5" width="4.5" height="4.5" rx="1" />
    </svg>
  );
}

function ChevronUpIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
        open ? "rotate-180" : ""
      }`}
    >
      <path
        d="M4 10L8 6L12 10"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-4 w-4"
    >
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

registerExamChrome(DEFAULT_CHROME_KEY, DefaultExamChrome);
