"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import type { CertificateLevelOption } from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import type { CertificateLevelId } from "@/types/exam";

interface LevelTabsProps {
  levels: readonly CertificateLevelOption[];
  /** Real exam count per level, shown as mono digits on every tab. */
  counts: Record<CertificateLevelId, number>;
  activeLevel: CertificateLevelId;
  onSelect: (level: CertificateLevelId) => void;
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
}: LevelTabsProps) {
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
    <nav aria-label="Chọn cấp độ">
      <SlidingTabs
        items={items}
        value={activeLevel}
        onChange={onSelect}
        ariaLabel="Danh sách cấp độ"
        role="toggle"
        size="md"
      />
    </nav>
  );
}
