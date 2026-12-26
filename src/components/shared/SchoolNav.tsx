"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import { swissFocusRing, swissMonoClass } from "@/components/ui/swissStyles";
import {
  formatGradeLabel,
  SCHOOL_GRADES,
  SCHOOL_SEMESTERS,
  schoolBucketKey,
} from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import type { SchoolGrade, SchoolSemester } from "@/types/exam";

interface SchoolNavProps {
  grade: SchoolGrade;
  semester: SchoolSemester;
  onSelectGrade: (grade: SchoolGrade) => void;
  onSelectSemester: (semester: SchoolSemester) => void;
  /** Optional exam counts keyed by `${grade}:${semester}`. */
  bucketCounts?: Record<string, number>;
}

/**
 * Shared School mode navigation:
 * - Compact responsive Grade 1–12 selector (single row on desktop, clean grid on smaller screens)
 * - Secondary HK1 / HK2 semester selector
 */
export default function SchoolNav({
  grade,
  semester,
  onSelectGrade,
  onSelectSemester,
  bucketCounts,
}: SchoolNavProps) {
  const gradeTotals = (g: SchoolGrade): number | null => {
    if (!bucketCounts) return null;
    return (
      (bucketCounts[schoolBucketKey(g, 1)] ?? 0) +
      (bucketCounts[schoolBucketKey(g, 2)] ?? 0)
    );
  };

  const semesterItems = SCHOOL_SEMESTERS.map((item) => {
    const count = bucketCounts?.[schoolBucketKey(grade, item.id)];
    return {
      id: item.key,
      label: item.label,
      meta: count !== undefined ? pad2(count) : undefined,
      dim: count !== undefined && count === 0,
    };
  });

  return (
    <div className="space-y-3">
      <nav aria-label="Chọn khối lớp">
        <div
          role="group"
          aria-label="Danh sách khối lớp từ 1 đến 12"
          className="grid grid-cols-4 rounded-[2px] border border-hub-border bg-hub-surface sm:grid-cols-6 xl:grid-cols-12"
        >
          {SCHOOL_GRADES.map((g, index) => {
            const active = g === grade;
            const total = gradeTotals(g);
            const dim = total !== null && total === 0 && !active;

            return (
              <button
                key={g}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectGrade(g)}
                className={`${swissFocusRing} ${swissMonoClass} relative flex min-h-[38px] items-center justify-center border-hub-border px-1.5 py-2 text-[11px] tracking-[0.04em] transition-colors duration-150 ${
                  index % 4 !== 0 ? "border-l" : ""
                } ${index >= 4 ? "border-t" : ""} ${
                  index % 6 === 0 ? "sm:border-l-0" : "sm:border-l"
                } ${index < 6 ? "sm:border-t-0" : "sm:border-t"} ${
                  index === 0 ? "xl:border-l-0" : "xl:border-l"
                } xl:border-t-0 ${
                  active
                    ? "bg-hub-accent font-semibold text-hub-accent-fg"
                    : `text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text ${
                        dim ? "opacity-55" : ""
                      }`
                }`}
              >
                {formatGradeLabel(g)}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`${swissMonoClass} text-[10px] tracking-[0.14em] text-hub-muted`}
        >
          Học kỳ
        </span>
        <SlidingTabs
          items={semesterItems}
          value={String(semester) as "1" | "2"}
          onChange={(key) => onSelectSemester(key === "2" ? 2 : 1)}
          ariaLabel="Chọn học kỳ"
          role="toggle"
          size="sm"
          bleed={false}
        />
      </div>
    </div>
  );
}
