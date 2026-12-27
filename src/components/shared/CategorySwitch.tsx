"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import { getHubDictionary, type HubLocale } from "@/lib/i18n";
import type { WorkspaceMode } from "@/types/exam";

interface CategorySwitchProps {
  value: WorkspaceMode;
  onChange: (mode: WorkspaceMode) => void;
  /** Defaults to `"vi"` so STUDIO keeps its existing Vietnamese chrome unchanged. */
  locale?: HubLocale;
  className?: string;
}

/**
 * Compact horizontal two-option mode switch shared by Hub and Studio:
 * Assessment (`exam` — Thi thử) vs Vocabulary (`vocabulary` — Học từ vựng).
 */
export default function CategorySwitch({
  value,
  onChange,
  locale = "vi",
  className = "",
}: CategorySwitchProps) {
  const t = getHubDictionary(locale);
  const items: readonly { id: WorkspaceMode; label: string }[] = [
    { id: "exam", label: t.modes.exam },
    { id: "vocabulary", label: t.modes.vocabulary },
  ];

  return (
    <div className={className}>
      <SlidingTabs
        items={items}
        value={value}
        onChange={onChange}
        ariaLabel={t.modes.ariaLabel}
        role="toggle"
        size="sm"
        bleed={false}
      />
    </div>
  );
}
