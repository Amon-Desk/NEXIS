"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import type { CertificateLevelOption } from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import { getHubDictionary, type HubLocale } from "@/lib/i18n";
import type { CertificateLevelId } from "@/types/exam";

interface LevelTabsProps {
  levels: readonly CertificateLevelOption[];
  /** Real exam count per level, shown as mono digits on every tab. */
  counts: Record<CertificateLevelId, number>;
  activeLevel: CertificateLevelId;
  onSelect: (level: CertificateLevelId) => void;
  /** Defaults to `"vi"` so STUDIO keeps its existing Vietnamese chrome unchanged. */
  locale?: HubLocale;
}

/**
 * Unified level switcher: one bordered track, 1px dividers between levels and
 * a solid accent highlight that slides to the picked level. Empty levels are
 * dimmed so students see at a glance which levels have exams; the bar scrolls
 * horizontally on small screens instead of wrapping into detached pills.
 */
export default function LevelTabs({
  levels,
  counts,
  activeLevel,
  onSelect,
  locale = "vi",
}: LevelTabsProps) {
  const t = getHubDictionary(locale);
  const items = levels.map((level) => {
    const count = counts[level.id] ?? 0;
    return {
      id: level.id,
      label: level.label,
      meta: pad2(count),
      dim: count === 0,
    };
  });

  return (
    <nav aria-label={t.academic.selectLevelAria}>
      <SlidingTabs
        items={items}
        value={activeLevel}
        onChange={onSelect}
        ariaLabel={t.academic.levelListAria}
        role="toggle"
        size="md"
      />
    </nav>
  );
}
