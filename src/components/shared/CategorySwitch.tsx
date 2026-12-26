"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import { EXAM_CATEGORIES } from "@/lib/category";
import type { ExamCategory } from "@/types/exam";

interface CategorySwitchProps {
  value: ExamCategory;
  onChange: (category: ExamCategory) => void;
  className?: string;
}

/**
 * Compact horizontal two-option segmented control shared by Hub and Studio.
 * Directly below the main page heading & description on both pages.
 */
export default function CategorySwitch({
  value,
  onChange,
  className = "",
}: CategorySwitchProps) {
  return (
    <div className={className}>
      <SlidingTabs
        items={EXAM_CATEGORIES}
        value={value}
        onChange={onChange}
        ariaLabel="Chọn danh mục đề thi"
        role="toggle"
        size="sm"
        bleed={false}
      />
    </div>
  );
}
