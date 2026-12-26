"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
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
    return "border-rose-500/40 bg-rose-500/10 text-rose-300";
  }
  if (remainingSec <= TIMER_WARN_SEC) {
    return "border-amber-500/40 bg-amber-500/10 text-amber-300";
  }
  return "border-hub-border bg-hub-surface text-hub-text";
}

/**
 * Fixed 48px exam bar: truncated title, inline mini audio player, total
 * progress, countdown timer and submit button all on one row.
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

  return (
    <header className="shrink-0 border-b border-hub-border bg-hub-bg/95 backdrop-blur-sm">
      <div
        className={`exam-container flex items-center gap-1 px-2 sm:gap-2 sm:px-4 ${examTopRowClass}`}
      >
        <h1
          title={title}
          className="hidden min-w-0 max-w-[32%] flex-1 truncate text-sm font-semibold text-hub-text sm:block lg:max-w-[240px] lg:flex-none"
        >
          {title}
        </h1>

        {audio && (
          <div
            className={
              audioVisible
                ? "flex min-w-0 flex-1 items-center justify-center"
                : "hidden"
            }
          >
            {audio}
          </div>
        )}

        <span
          title={`${t.examChrome.answeredLabel} ${answeredCount}/${totalQuestions} ${t.examChrome.questionsUnit}`}
          className="ml-auto shrink-0 rounded-none border border-hub-border bg-hub-surface px-2 py-1 text-[11px] font-medium whitespace-nowrap text-hub-muted"
        >
          <span className="sr-only sm:not-sr-only">
            {t.examChrome.answeredLabel}{" "}
          </span>
          <span className="font-mono text-hub-text tabular-nums">
            {answeredCount}/{totalQuestions}
          </span>
          <span className="sr-only sm:not-sr-only">
            {" "}
            {t.examChrome.questionsUnit}
          </span>
        </span>

        <span
          role="timer"
          aria-label={t.examChrome.timeRemainingAria}
          className={`shrink-0 rounded-none border px-2 py-1 font-mono text-xs font-semibold tabular-nums sm:text-sm ${timerToneClass(remainingSec)}`}
        >
          {formatTime(remainingSec)}
        </span>

        <SlideButton
          type="button"
          variant="primary"
          size="sm"
          arrow="none"
          onClick={onSubmit}
          className="!min-h-0 h-8 shrink-0 px-3"
        >
          {t.examChrome.submit}
        </SlideButton>
      </div>
    </header>
  );
}
