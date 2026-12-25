"use client";

import type { LevelOption } from "@/lib/catalog";
import { pad2 } from "@/lib/hubFormat";
import type { LevelId } from "@/types/exam";
import { hubFocusRing } from "./hubStyles";

interface LevelTabsProps {
  levels: readonly LevelOption[];
  /** Real exam count per level, shown as mono digits on every tab. */
  counts: Record<LevelId, number>;
  activeLevel: LevelId;
  onSelect: (level: LevelId) => void;
}

/**
 * Unified level switcher: one bordered track, 1px dividers between levels and
 * a solid accent fill on the active level. Empty levels are dimmed so students
 * see at a glance which levels have exams; the bar scrolls horizontally on
 * small screens instead of wrapping into detached pills.
 */
export default function LevelTabs({
  levels,
  counts,
  activeLevel,
  onSelect,
}: LevelTabsProps) {
  return (
    <nav
      aria-label="Chọn cấp độ"
      className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
    >
      <div className="flex min-w-full rounded-[2px] border border-hub-border bg-hub-surface">
        {levels.map((level, index) => {
          const count = counts[level.id] ?? 0;
          const active = level.id === activeLevel;

          return (
            <button
              key={level.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(level.id)}
              className={`${hubFocusRing} flex min-h-[44px] flex-1 items-center justify-center gap-2 px-3 py-2 text-sm whitespace-nowrap transition-colors duration-150 sm:px-4 ${
                index > 0 ? "border-l border-hub-border" : ""
              } ${
                active
                  ? "bg-hub-accent font-semibold text-hub-accent-fg"
                  : `text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text ${
                      count === 0 ? "opacity-45" : ""
                    }`
              }`}
            >
              {level.label}
              <span className="font-mono text-[11px] leading-none tabular-nums">
                {pad2(count)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
