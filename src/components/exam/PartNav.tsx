"use client";

import { useLocale } from "@/components/shared/LocaleContext";
import SlideButton from "@/components/ui/SlideButton";
import { focusRingClass } from "@/components/ui/styles";
import { swissActiveGlowClass } from "@/components/ui/swissStyles";
import type { PartProgress } from "@/lib/answers";
import { formatPartTabLabel } from "@/lib/partLayout";
import type { ExamPart } from "@/types/exam";
import { examPartRowClass } from "./PartContent";

interface PartNavProps {
  parts: ExamPart[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

interface PartTabsProps extends PartNavProps {
  progress: PartProgress[];
  navOpen?: boolean;
  flaggedCount?: number;
  onToggleNav?: () => void;
}

const tabBaseClass =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-none border px-2 font-mono text-xs font-medium whitespace-nowrap transition-colors duration-150 active:translate-y-px sm:px-2.5";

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
  navOpen = false,
  flaggedCount = 0,
  onToggleNav,
}: PartTabsProps) {
  const { t } = useLocale();

  return (
    <nav
      aria-label={t.examChrome.examPartsAria}
      className="shrink-0 border-b border-hub-border bg-hub-bg"
    >
      <div
        className={`exam-container flex items-center gap-1.5 px-2 sm:px-4 ${examPartRowClass}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {parts.map((part, index) => {
            const active = index === currentIndex;
            const done = progress[index];
            const complete = done?.complete ?? false;
            const answered = done?.answered ?? 0;
            const total = done?.total ?? 0;

            const tabLabel = formatPartTabLabel(
              part,
              t.examChrome.partLabel(index),
            );

            return (
              <button
                key={part.id}
                type="button"
                title={part.title || tabLabel}
                aria-current={active ? "page" : undefined}
                onClick={() => onSelect(index)}
                className={`${tabBaseClass} ${focusRingClass} ${tabToneClass(active, complete)}`}
              >
                <span>{tabLabel}</span>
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

        {onToggleNav && (
          <button
            type="button"
            aria-expanded={navOpen}
            onClick={onToggleNav}
            title={t.examChrome.questionsNavTitle}
            className={`${tabBaseClass} ${focusRingClass} shrink-0 ${
              navOpen
                ? `border-hub-accent bg-hub-accent font-semibold text-hub-accent-fg ${swissActiveGlowClass}`
                : "border-hub-border bg-hub-surface text-hub-text hover:border-hub-muted/60"
            }`}
          >
            <GridIcon />
            <span className="hidden sm:inline">
              {t.examChrome.questionsNavButton}
            </span>
            {flaggedCount > 0 && (
              <span
                className={`px-1 font-mono text-[10px] tabular-nums ${
                  navOpen
                    ? "bg-zinc-950/20 text-hub-accent-fg"
                    : "border border-amber-400/50 bg-amber-400/15 text-amber-300"
                }`}
              >
                {flaggedCount}
              </span>
            )}
          </button>
        )}
      </div>
    </nav>
  );
}

function GridIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 12"
      className="h-3 w-3"
      fill="currentColor"
    >
      <path d="M1.5 1.5h2.5v2.5H1.5zM5 1.5h2.5v2.5H5zM8.5 1.5H11v2.5H8.5zM1.5 5h2.5v2.5H1.5zM5 5h2.5v2.5H5zM8.5 5H11v2.5H8.5zM1.5 8.5h2.5V11H1.5zM5 8.5h2.5V11H5zM8.5 8.5H11V11H8.5z" />
    </svg>
  );
}

/** Previous/next part controls shown below the active part. */
export function PartPager({ parts, currentIndex, onSelect }: PartNavProps) {
  const { t } = useLocale();
  const lastIndex = Math.max(0, parts.length - 1);

  return (
    <div className="flex items-center gap-2.5">
      <SlideButton
        type="button"
        variant="secondary"
        size="sm"
        arrow="left"
        className="flex-1"
        disabled={currentIndex <= 0}
        onClick={() => onSelect(currentIndex - 1)}
      >
        {t.examChrome.previousPart}
      </SlideButton>
      <SlideButton
        type="button"
        variant="secondary"
        size="sm"
        arrow="right"
        className="flex-1"
        disabled={currentIndex >= lastIndex}
        onClick={() => onSelect(currentIndex + 1)}
      >
        {t.examChrome.nextPart}
      </SlideButton>
    </div>
  );
}
