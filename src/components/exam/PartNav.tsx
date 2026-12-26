"use client";

import SlideButton from "@/components/ui/SlideButton";
import { focusRingClass } from "@/components/ui/styles";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";
import type { PartProgress } from "@/lib/answers";
import type { ExamPart } from "@/types/exam";
import { examPartRowClass } from "./PartContent";

interface PartNavProps {
  parts: ExamPart[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

interface PartTabsProps extends PartNavProps {
  /** Completion of each part, in the same order as `parts`. */
  progress: PartProgress[];
}

const tabBaseClass =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-none border px-2 font-mono text-xs font-medium whitespace-nowrap transition-colors duration-150 active:translate-y-px sm:px-2.5";

/** Active tab wins over the "answered" tone so the current part stays obvious. */
function tabToneClass(active: boolean, complete: boolean): string {
  if (active) {
    return `border-hub-accent bg-hub-accent font-semibold text-hub-accent-fg ${swissActiveGlowClass}`;
  }
  if (complete) {
    return "border-hub-accent/40 bg-hub-accent/10 text-hub-accent hover:border-hub-accent/70";
  }
  return "border-hub-border bg-hub-surface text-hub-muted hover:border-hub-muted/50 hover:text-hub-text";
}

/** Fixed 36px part bar: one scrollable row of tabs showing part completion. */
export function PartTabs({
  parts,
  progress,
  currentIndex,
  onSelect,
}: PartTabsProps) {
  return (
    <nav
      aria-label="Exam parts"
      className="shrink-0 border-b border-hub-border bg-hub-bg"
    >
      <div
        className={`exam-container flex items-center gap-1.5 overflow-x-auto px-2 [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden ${examPartRowClass}`}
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
                    ? "text-hub-accent-fg/80"
                    : complete
                      ? "text-hub-accent/80"
                      : "text-hub-muted"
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
      <SlideButton
        type="button"
        variant="secondary"
        size="md"
        arrow="left"
        className="flex-1"
        disabled={currentIndex <= 0}
        onClick={() => onSelect(currentIndex - 1)}
      >
        Previous part
      </SlideButton>
      <SlideButton
        type="button"
        variant="secondary"
        size="md"
        arrow="right"
        className="flex-1"
        disabled={currentIndex >= lastIndex}
        onClick={() => onSelect(currentIndex + 1)}
      >
        Next part
      </SlideButton>
    </div>
  );
}