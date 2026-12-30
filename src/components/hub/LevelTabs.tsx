"use client";

import { useRef, type KeyboardEvent } from "react";
import {
  swissSelectorCellActiveClass,
  swissSelectorCellBaseClass,
  swissSelectorCellInactiveClass,
  swissSelectorGridClass,
} from "@/components/ui/swissStyles";
import type { CertificateLevelOption } from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import { getHubDictionary, type HubLocale } from "@/lib/i18n";
import type { CertificateLevelId } from "@/types/exam";

interface LevelTabsProps {
  levels: readonly CertificateLevelOption[];
  /** Optional real item count per level, shown as mono digits on every tab. */
  counts?: Partial<Record<CertificateLevelId, number>>;
  activeLevel: CertificateLevelId;
  onSelect: (level: CertificateLevelId) => void;
  /** Defaults to `"vi"` so STUDIO keeps its existing Vietnamese chrome unchanged. */
  locale?: HubLocale;
}

/**
 * Responsive certificate level selector: 3×2 grid on mobile (all 6 levels
 * visible with no horizontal scroll) and 6 equal-width columns from `sm` upward.
 */
export default function LevelTabs({
  levels,
  counts,
  activeLevel,
  onSelect,
  locale = "vi",
}: LevelTabsProps) {
  const t = getHubDictionary(locale);
  const buttonsRef = useRef(new Map<CertificateLevelId, HTMLButtonElement>());

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = levels[(index + step + levels.length) % levels.length];
    if (!next) return;
    onSelect(next.id);
    buttonsRef.current.get(next.id)?.focus();
  }

  return (
    <nav aria-label={t.academic.selectLevelAria}>
      <div
        role="group"
        aria-label={t.academic.levelListAria}
        className={`${swissSelectorGridClass} grid-cols-2 sm:grid-cols-5`}
      >
        {levels.map((level, index) => {
          const count = counts?.[level.id];
          const active = level.id === activeLevel;
          const dim = count !== undefined && count === 0 && !active;

          return (
            <button
              key={level.id}
              ref={(node) => {
                if (node) buttonsRef.current.set(level.id, node);
                else buttonsRef.current.delete(level.id);
              }}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(level.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={`${swissSelectorCellBaseClass} min-h-[42px] px-1.5 py-2 text-xs sm:min-h-[44px] sm:px-2 sm:text-[13px] ${
                active
                  ? swissSelectorCellActiveClass
                  : swissSelectorCellInactiveClass
              }`}
            >
              <span
                className={`inline-flex min-w-0 items-baseline justify-center gap-1.5 ${
                  dim ? "opacity-45" : ""
                }`}
              >
                <span className="truncate">{level.label}</span>
                {count !== undefined && (
                  <span className="shrink-0 font-mono text-[10px] leading-none tabular-nums sm:text-[11px]">
                    {pad2(count)}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
