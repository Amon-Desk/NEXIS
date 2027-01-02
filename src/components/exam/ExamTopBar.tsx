"use client";

import { useState, type ReactNode } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
import { focusRingClass } from "@/components/ui/styles";
import { formatTime } from "@/lib/time";
import { examTopRowClass } from "./PartContent";

interface ExamTopBarProps {
  title: string;
  remainingSec: number;
  answeredCount: number;
  totalQuestions: number;
  onSubmit: () => void;
  audio?: ReactNode;
  audioVisible?: boolean;
}

const TIMER_WARN_SEC = 5 * 60;
const TIMER_URGENT_SEC = 60;

function timerToneClass(remainingSec: number): string {
  if (remainingSec <= TIMER_URGENT_SEC) {
    return "border-rose-500/50 bg-rose-500/15 text-rose-400 animate-pulse";
  }
  if (remainingSec <= TIMER_WARN_SEC) {
    return "border-amber-500/50 bg-amber-500/15 text-amber-400";
  }
  return "border-hub-border/70 bg-hub-surface/80 text-hub-text";
}

function ClockIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0 opacity-80"
    >
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 4.5V8l2.25 1.5" />
    </svg>
  );
}

/**
 * Industry-standard 56px CBT top bar: clean exam title, contextual Listening
 * audio player (hidden on Reading/Writing), de-boxed progress readout,
 * Bluebook-style collapsible countdown timer (auto-reveals at <= 5 min),
 * and a prominent Primary Submit CTA, plus a subtle bottom progress hairline.
 */
export default function ExamTopBar({
  title,
  remainingSec,
  answeredCount,
  totalQuestions,
  onSubmit,
  audio,
  audioVisible = false,
}: ExamTopBarProps) {
  const { t } = useLocale();
  const [timerHidden, setTimerHidden] = useState(false);

  // Bluebook standard: always reveal timer in the final 5 minutes.
  const showTimerValue = !timerHidden || remainingSec <= TIMER_WARN_SEC;
  const progressPct =
    totalQuestions > 0
      ? Math.min(100, Math.round((answeredCount / totalQuestions) * 100))
      : 0;

  return (
    <header className="relative shrink-0 border-b border-hub-border bg-hub-bg/95 backdrop-blur-md">
      <div
        className={`exam-container flex items-center gap-2 px-3 sm:gap-3 sm:px-5 ${examTopRowClass}`}
      >
        <h1
          title={title}
          className={`hidden min-w-0 truncate font-sans text-sm font-semibold tracking-tight text-hub-text sm:block ${
            audioVisible
              ? "max-w-[200px] lg:max-w-[240px]"
              : "max-w-[300px] lg:max-w-[440px]"
          }`}
        >
          {title}
        </h1>

        {audio && (
          <div
            className={
              audioVisible
                ? "flex min-w-0 flex-1 items-center justify-center px-1 sm:px-2"
                : "hidden"
            }
          >
            {audio}
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {/* De-boxed progress indicator (clean typography, no button-like border) */}
          <span
            title={`${t.examChrome.answeredLabel} ${answeredCount}/${totalQuestions} ${t.examChrome.questionsUnit}`}
            className="hidden shrink-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap text-hub-muted md:inline-flex"
          >
            <span>{t.examChrome.answeredLabel}</span>
            <span className="font-mono text-xs font-semibold text-hub-text tabular-nums">
              {answeredCount}/{totalQuestions}
            </span>
          </span>

          {/* Collapsible CBT countdown timer */}
          <button
            type="button"
            role="timer"
            aria-label={t.examChrome.timeRemainingAria}
            title={
              remainingSec <= TIMER_WARN_SEC
                ? t.examChrome.timeRemainingAria
                : showTimerValue
                  ? "Bấm để ẩn đồng hồ"
                  : "Bấm để hiện đồng hồ"
            }
            onClick={() => {
              if (remainingSec > TIMER_WARN_SEC) {
                setTimerHidden((prev) => !prev);
              }
            }}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 font-mono text-sm font-semibold tabular-nums transition-colors ${focusRingClass} ${timerToneClass(remainingSec)}`}
          >
            <ClockIcon />
            <span>{showTimerValue ? formatTime(remainingSec) : "••:••"}</span>
          </button>

          {/* Primary CTA: prominent, balanced Submit button */}
          <SlideButton
            type="button"
            variant="primary"
            size="md"
            arrow="none"
            onClick={onSubmit}
            className="!min-h-0 h-10 shrink-0 rounded-xl px-5 text-xs font-bold tracking-[0.05em] shadow-sm"
          >
            {t.examChrome.submit}
          </SlideButton>
        </div>
      </div>

      {/* Subtle 2px completion progress bar along bottom edge of header */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-transparent"
      >
        <div
          className="h-full bg-hub-accent transition-[width] duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </header>
  );
}
