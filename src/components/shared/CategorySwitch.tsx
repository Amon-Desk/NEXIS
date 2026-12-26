"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import { getHubDictionary, type HubLocale } from "@/lib/i18n";
import type { ExamCategory } from "@/types/exam";

interface CategorySwitchProps {
  value: ExamCategory;
  onChange: (category: ExamCategory) => void;
  /** Defaults to `"vi"` so STUDIO keeps its existing Vietnamese chrome unchanged. */
  locale?: HubLocale;
  className?: string;
}

/**
 * Compact horizontal two-option segmented control shared by Hub and Studio.
 * Directly below the main page heading & description on both pages.
 */
export default function CategorySwitch({
  value,
  onChange,
  locale = "vi",
  className = "",
}: CategorySwitchProps) {
  const t = getHubDictionary(locale);
  const items: readonly { id: ExamCategory; label: string }[] = [
    { id: "certificate", label: t.domains.certificate },
    { id: "school", label: t.domains.school },
  ];

  return (
    <div className={className}>
      <SlidingTabs
        items={items}
        value={value}
        onChange={onChange}
        ariaLabel={t.domains.ariaLabel}
        role="toggle"
        size="sm"
        bleed={false}
      />
    </div>
  );
}
