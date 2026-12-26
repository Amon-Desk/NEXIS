"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import {
  swissActiveControlClass,
  swissInsetFocusRing,
  swissMonoClass,
} from "@/components/ui/swissStyles";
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
          className="box-border grid grid-cols-4 gap-px rounded-none border border-hub-border bg-hub-border sm:grid-cols-6 xl:grid-cols-12"
        >
          {SCHOOL_GRADES.map((g) => {
            const active = g === grade;
            const total = gradeTotals(g);
            const dim = total !== null && total === 0 && !active;

            return (
              <button
                key={g}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectGrade(g)}
                className={`${swissInsetFocusRing} ${swissMonoClass} relative box-border flex min-h-[38px] items-center justify-center rounded-none px-1.5 py-2 text-[11px] tracking-[0.04em] transition-colors duration-150 focus-visible:z-20 motion-reduce:transition-none ${
                  active
                    ? `z-10 ${swissActiveControlClass}`
                    : "z-0 bg-hub-surface text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                }`}
              >
                <span className={dim ? "opacity-55" : undefined}>
                  {formatGradeLabel(g)}
                </span>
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
