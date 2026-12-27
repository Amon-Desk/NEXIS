"use client";

import SlidingTabs from "@/components/ui/SlidingTabs";
import {
  swissMonoClass,
  swissSelectorCellActiveClass,
  swissSelectorCellBaseClass,
  swissSelectorCellInactiveClass,
  swissSelectorGridClass,
} from "@/components/ui/swissStyles";
import {
  SCHOOL_GRADES,
  SCHOOL_SEMESTERS,
  schoolBucketKey,
} from "@/lib/category";
import { pad2 } from "@/lib/hubFormat";
import { getHubDictionary, type HubLocale } from "@/lib/i18n";
import type { SchoolGrade, SchoolSemester } from "@/types/exam";

interface SchoolNavProps {
  grade: SchoolGrade;
  semester: SchoolSemester;
  onSelectGrade: (grade: SchoolGrade) => void;
  onSelectSemester: (semester: SchoolSemester) => void;
  /** Optional exam counts keyed by `${grade}:${semester}`. */
  bucketCounts?: Record<string, number>;
  /** Defaults to `"vi"` so STUDIO keeps its existing Vietnamese chrome unchanged. */
  locale?: HubLocale;
}

/**
 * Shared School mode navigation:
 * - Compact responsive Grade 1–12 selector (single row on desktop, clean grid on smaller screens)
 * - Secondary semester selector
 */
export default function SchoolNav({
  grade,
  semester,
  onSelectGrade,
  onSelectSemester,
  bucketCounts,
  locale = "vi",
}: SchoolNavProps) {
  const t = getHubDictionary(locale);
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
      label: t.academic.semesterShort(item.id),
      meta: count !== undefined ? pad2(count) : undefined,
      dim: count !== undefined && count === 0,
    };
  });

  return (
    <div className="space-y-3">
      <nav aria-label={t.academic.selectGradeAria}>
        <div
          role="group"
          aria-label={t.academic.gradeListAria}
          className={`${swissSelectorGridClass} grid-cols-4 sm:grid-cols-6 xl:grid-cols-12`}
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
                className={`${swissSelectorCellBaseClass} ${swissMonoClass} min-h-[38px] px-1 py-2 text-[10px] tracking-[0.04em] whitespace-nowrap sm:px-1.5 sm:text-[11px] ${
                  active
                    ? swissSelectorCellActiveClass
                    : swissSelectorCellInactiveClass
                }`}
              >
                <span className={dim ? "opacity-55" : undefined}>
                  {t.academic.gradeLabel(g)}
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
          {t.academic.semester}
        </span>
        <SlidingTabs
          items={semesterItems}
          value={String(semester) as "1" | "2"}
          onChange={(key) => onSelectSemester(key === "2" ? 2 : 1)}
          ariaLabel={t.academic.selectSemesterAria}
          role="toggle"
          size="sm"
          bleed={false}
        />
      </div>
    </div>
  );
}
