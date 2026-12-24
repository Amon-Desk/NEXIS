"use client";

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
    <tr className="border-b border-zinc-800/70 hover:bg-zinc-800/40">
      <td className="px-5 py-3 sm:px-6">
        <input
          type="checkbox"
          aria-label={`Select submission by ${row.student_name}`}
          checked={selected}
          onChange={() => onToggleSelect(row.id)}
          className="h-4 w-4 accent-emerald-500"
        />
      </td>
      <td className="px-3 py-3">
        <p className="font-medium text-zinc-100">{row.student_name}</p>
        {row.student_class && (
          <p className="text-xs text-zinc-500">Class {row.student_class}</p>
        )}
      </td>
      <td className="px-3 py-3 text-zinc-300">
        {row.exam_title ?? row.exam_id}
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-zinc-100">
        <span className="font-semibold">{row.score}</span>
        <span className="text-zinc-500">/{row.total_questions}</span>
        <span className="ml-2 text-xs text-emerald-400">
          {formatPercentage(row)}
        </span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-zinc-400">
        {formatDuration(row.duration_seconds)}
      </td>
      <td className="px-3 py-3 whitespace-nowrap text-zinc-400">
        {formatSubmittedAt(row.submitted_at)}
      </td>
      <td className="px-3 py-3 text-right whitespace-nowrap sm:pr-6">
        <button
          type="button"
          onClick={() => onToggleDetails(row.id)}
          aria-expanded={expanded}
          className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-400 hover:text-emerald-300"
        >
          {expanded ? "Hide answers" : "View answers"}
        </button>
      </td>
    </tr>
  );
}
