"use client";

import {
  swissFocusRing,
  swissTagAccentClass,
  swissTagClass,
  swissTagMutedClass,
  swissTagSuccessClass,
  swissTdClass,
} from "@/components/ui/swissStyles";
import {
  resolveSkillScopeFromProvenance,
  SKILL_SCOPE_LABELS,
} from "@/lib/modular/skillScopes";
import {
  ASSESSMENT_ORIGIN_LABELS,
  resolveAssessmentOrigin,
} from "@/lib/modular/types";
import {
  formatDuration,
  formatPercentage,
  formatSubmittedAt,
} from "@/lib/studioFormat";
import type { ExamResultRow } from "@/lib/types/studio";

interface StudioResultRowProps {
  row: ExamResultRow;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  expanded: boolean;
  onToggleDetails: (id: string) => void;
}

/** Semantic Pending Yellow tag, clearly distinguishable in both Certificate and School themes. */
const PENDING_TAG_CLASS = `${swissTagClass} border-yellow-400/75 bg-yellow-400/15 text-yellow-200`;

/** One submission row of the Teacher Studio results table. */
export default function StudioResultRow({
  row,
  selected,
  onToggleSelect,
  expanded,
  onToggleDetails,
}: StudioResultRowProps) {
  const pendingCount = Number(row.pending_manual_count) || 0;
  const isPending = row.grading_status === "pending_manual" || pendingCount > 0;
  const hasManualGrades =
    !isPending &&
    row.manual_score !== null &&
    row.manual_score !== undefined;
  const origin = resolveAssessmentOrigin(row);
  const isSimulacrum = origin !== "standard";
  const skillScope = isSimulacrum
    ? resolveSkillScopeFromProvenance(row.provenance)
    : "full";

  return (
    <tr
      className={`transition-colors duration-150 ${
        selected ? "bg-hub-accent/5" : "hover:bg-hub-surface-hover"
      }`}
    >
      <td className={swissTdClass}>
        <input
          type="checkbox"
          aria-label={`Chọn bài nộp của ${row.student_name}`}
          checked={selected}
          onChange={() => onToggleSelect(row.id)}
          className="h-4 w-4 accent-hub-accent"
        />
      </td>
      <td className={swissTdClass}>
        <p className="font-medium text-hub-text">{row.student_name}</p>
        {row.student_class && (
          <p className="text-xs text-hub-muted">Lớp {row.student_class}</p>
        )}
      </td>
      <td className={`${swissTdClass} text-hub-muted`}>
        <div className="flex flex-wrap items-center gap-2">
          <span>{row.exam_title ?? row.exam_id}</span>
          <span
            className={isSimulacrum ? swissTagAccentClass : swissTagMutedClass}
          >
            {ASSESSMENT_ORIGIN_LABELS[origin]}
          </span>
          {isSimulacrum && skillScope !== "full" && (
            <span className={swissTagMutedClass}>
              {SKILL_SCOPE_LABELS[skillScope]}
            </span>
          )}
          {isPending && (
            <span className={PENDING_TAG_CLASS}>
              Chờ chấm{pendingCount > 0 ? ` (${pendingCount})` : ""}
            </span>
          )}
          {hasManualGrades && (
            <span className={swissTagSuccessClass}>Đã chấm</span>
          )}
        </div>
      </td>
      <td className={`${swissTdClass} whitespace-nowrap`}>
        <div>
          <span className="font-mono font-semibold tabular-nums text-hub-text">
            {row.score}
          </span>
          <span className="font-mono text-hub-muted tabular-nums">
            /{row.total_questions}
          </span>
          <span className="ml-2 font-mono text-xs text-hub-accent tabular-nums">
            {formatPercentage(row)}
          </span>
        </div>
        {hasManualGrades && row.manual_total === null && (
          <p className="mt-0.5 font-mono text-[11px] text-emerald-300 tabular-nums">
            Tự luận: {row.manual_score}
          </p>
        )}
      </td>
      <td
        className={`${swissTdClass} font-mono text-xs whitespace-nowrap text-hub-muted tabular-nums`}
      >
        {formatDuration(row.duration_seconds)}
      </td>
      <td
        className={`${swissTdClass} font-mono text-xs whitespace-nowrap text-hub-muted tabular-nums`}
      >
        {formatSubmittedAt(row.submitted_at)}
      </td>
      <td className={`${swissTdClass} text-right whitespace-nowrap`}>
        <button
          type="button"
          onClick={() => onToggleDetails(row.id)}
          aria-expanded={expanded}
          className={`min-h-[32px] rounded-[2px] border px-3 font-mono text-[10px] tracking-[0.1em] uppercase transition-colors duration-150 ${swissFocusRing} ${
            isPending
              ? "border-yellow-400/70 bg-yellow-400/10 text-yellow-200 hover:bg-yellow-400/20"
              : "border-hub-border bg-hub-surface text-hub-text hover:border-hub-accent hover:text-hub-accent"
          }`}
        >
          {expanded
            ? "Ẩn chi tiết"
            : isPending
              ? "Chấm bài"
              : "Xem đáp án"}
        </button>
      </td>
    </tr>
  );
}
