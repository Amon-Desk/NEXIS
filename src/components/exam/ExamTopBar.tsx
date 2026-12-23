import { primaryButtonClass } from "@/components/ui/styles";
import { formatTime } from "@/lib/time";

interface ExamTopBarProps {
  title: string;
  remainingSec: number;
  answeredCount: number;
  totalQuestions: number;
  onSubmit: () => void;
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

/** Sticky exam bar: title, progress, countdown timer and submit button. */
export default function ExamTopBar({
  title,
  remainingSec,
  answeredCount,
  totalQuestions,
  onSubmit,
}: ExamTopBarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-1.5 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <h1
            title={title}
            className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-100 sm:text-base"
          >
            {title}
          </h1>

          <span
            role="timer"
            aria-label="Thời gian còn lại"
            className={`shrink-0 rounded-md border px-2 py-1 font-mono text-base font-semibold tabular-nums sm:text-lg ${timerToneClass(remainingSec)}`}
          >
            {formatTime(remainingSec)}
          </span>

          <button
            type="button"
            onClick={onSubmit}
            className={`${primaryButtonClass} shrink-0`}
          >
            Nộp bài
          </button>
        </div>

        <p className="text-xs text-zinc-400">
          Đã làm {answeredCount}/{totalQuestions} câu
        </p>
      </div>
    </header>
  );
}
