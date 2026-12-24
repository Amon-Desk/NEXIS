import type { ReactNode } from "react";
import { compactPrimaryButtonClass } from "@/components/ui/styles";
import { formatTime } from "@/lib/time";
import { examTopRowClass } from "./examLayout";

interface ExamTopBarProps {
  title: string;
  remainingSec: number;
  answeredCount: number;
  totalQuestions: number;
  onSubmit: () => void;
  /** Middle slot: the inline mini audio player. */
  audio?: ReactNode;
  /** False when the active part has no audio: the slot collapses, playback continues. */
  audioVisible?: boolean;
  /** Matches the wider book-first body so the chrome lines up with the sheet. */
  wide?: boolean;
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
  return "border-zinc-800 bg-zinc-900 text-zinc-100";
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
  wide = false,
}: ExamTopBarProps) {
  return (
    <header className="shrink-0 border-b border-zinc-800 bg-zinc-950">
      <div
        className={`mx-auto flex w-full ${wide ? "max-w-6xl" : "max-w-4xl"} items-center gap-1 px-2 sm:gap-2 sm:px-4 ${examTopRowClass}`}
      >
        {/* Phones drop the title so the audio controls get the whole free width. */}
        <h1
          title={title}
          className="hidden min-w-0 max-w-[32%] flex-1 truncate text-sm font-semibold text-zinc-100 sm:block lg:max-w-[240px] lg:flex-none"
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
          title={`Answered ${answeredCount}/${totalQuestions} questions`}
          className="ml-auto shrink-0 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-zinc-300"
        >
          <span className="sr-only sm:not-sr-only">Answered </span>
          <span className="font-mono tabular-nums">
            {answeredCount}/{totalQuestions}
          </span>
          <span className="sr-only sm:not-sr-only"> questions</span>
        </span>

        <span
          role="timer"
          aria-label="Time remaining"
          className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums sm:text-sm ${timerToneClass(remainingSec)}`}
        >
          {formatTime(remainingSec)}
        </span>

        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onSubmit}
          className={`${compactPrimaryButtonClass} shrink-0`}
        >
          Submit
        </button>
      </div>
    </header>
  );
}