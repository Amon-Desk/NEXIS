"use client";

import { swissFocusRing, swissTdClass } from "@/components/ui/swissStyles";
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

/** One submission row of the Teacher Studio results table. */
export default function StudioResultRow({
  row,
  selected,
  onToggleSelect,
  expanded,
  onToggleDetails,
}: StudioResultRowProps) {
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
        {row.exam_title ?? row.exam_id}
      </td>
      <td className={`${swissTdClass} whitespace-nowrap`}>
        <span className="font-mono font-semibold tabular-nums text-hub-text">
          {row.score}
        </span>
        <span className="font-mono text-hub-muted tabular-nums">
          /{row.total_questions}
        </span>
        <span className="ml-2 font-mono text-xs text-hub-accent tabular-nums">
          {formatPercentage(row)}
        </span>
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
          className={`min-h-[32px] rounded-[2px] border border-hub-border bg-hub-surface px-3 font-mono text-[10px] tracking-[0.1em] text-hub-text uppercase transition-colors duration-150 hover:border-hub-accent hover:text-hub-accent ${swissFocusRing}`}
        >
          {expanded ? "Ẩn đáp án" : "Xem đáp án"}
        </button>
      </td>
    </tr>
  );
}
