import { focusRingClass, secondaryButtonClass } from "@/components/ui/styles";
import type { PartProgress } from "@/lib/answers";
import type { ExamPart } from "@/types/exam";
import { examPartRowClass } from "./examLayout";

interface PartNavProps {
  parts: ExamPart[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

interface PartTabsProps extends PartNavProps {
  /** Completion of each part, in the same order as `parts`. */
  progress: PartProgress[];
  /** Matches the wider book-first body so the tabs line up with the sheet. */
  wide?: boolean;
}

const tabBaseClass =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap transition active:translate-y-px sm:px-2.5";

/** Active tab wins over the "answered" tone so the current part stays obvious. */
function tabToneClass(active: boolean, complete: boolean): string {
  if (active) {
    return "border-emerald-500 bg-emerald-600 text-white shadow-[0_2px_0_0_#065f46]";
  }
  if (complete) {
    return "border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:border-emerald-500/70";
  }
  return "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100";
}

/** Fixed 36px part bar: one scrollable row of tabs showing part completion. */
export function PartTabs({
  parts,
  progress,
  currentIndex,
  onSelect,
  wide = false,
}: PartTabsProps) {
  return (
    <nav
      aria-label="Exam parts"
      className="shrink-0 border-b border-zinc-800 bg-zinc-950"
    >
      <div
        className={`mx-auto flex w-full ${wide ? "max-w-6xl" : "max-w-4xl"} items-center gap-1.5 overflow-x-auto px-2 [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden ${examPartRowClass}`}
      >
        {parts.map((part, index) => {
          const active = index === currentIndex;
          const done = progress[index];
          const complete = done?.complete ?? false;
          const answered = done?.answered ?? 0;
          const total = done?.total ?? 0;

          return (
            <button
              key={part.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onSelect(index)}
              className={`${tabBaseClass} ${focusRingClass} ${tabToneClass(active, complete)}`}
            >
              <span>Part {index + 1}</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  active
                    ? "text-emerald-50"
                    : complete
                      ? "text-emerald-300"
                      : "text-zinc-500"
                }`}
              >
                {answered}/{total}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Previous/next part controls shown below the active part. */
export function PartPager({ parts, currentIndex, onSelect }: PartNavProps) {
  const lastIndex = Math.max(0, parts.length - 1);

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className={`${secondaryButtonClass} flex-1`}
        disabled={currentIndex <= 0}
        onClick={() => onSelect(currentIndex - 1)}
      >
        Previous part
      </button>
      <button
        type="button"
        className={`${secondaryButtonClass} flex-1`}
        disabled={currentIndex >= lastIndex}
        onClick={() => onSelect(currentIndex + 1)}
      >
        Next part
      </button>
    </div>
  );
}