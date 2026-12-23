"use client";

import { useState } from "react";
import { cardClass, dangerButtonClass, inputClass } from "@/components/ui/styles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import {
  formatDuration,
  formatPercentage,
  formatSubmittedAt,
  matchesQuery,
} from "@/lib/studioFormat";
import type { ExamResultRow } from "@/lib/types/studio";

const DELETE_FALLBACK_ERROR = "Không thể xoá bài nộp. Vui lòng thử lại.";

interface StudioResultsTableProps {
  results: ExamResultRow[];
  /** Message shown when the list could not be loaded. */
  error: string;
  /** Called with the ids that were deleted on the server. */
  onDeleted: (ids: string[]) => void;
}

/** Submitted results table with search, selection and bulk deletion. */
export default function StudioResultsTable({
  results,
  error,
  onDeleted,
}: StudioResultsTableProps) {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState("");

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? results.filter((row) => matchesQuery(row, needle))
    : results;
  const selectedVisibleCount = visible.filter((row) =>
    selectedIds.includes(row.id),
  ).length;
  const allVisibleSelected =
    visible.length > 0 && selectedVisibleCount === visible.length;

  function toggleRow(id: string) {
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  }

  function toggleAllVisible() {
    const visibleIds = visible.map((row) => row.id);
    setSelectedIds((previous) =>
      allVisibleSelected
        ? previous.filter((id) => !visibleIds.includes(id))
        : [...new Set([...previous, ...visibleIds])],
    );
  }

  async function handleDelete() {
    if (deleting || selectedIds.length === 0) return;
    const confirmed = window.confirm(
      `Xoá ${selectedIds.length} bài nộp đã chọn? Hành động này không thể hoàn tác.`,
    );
    if (!confirmed) return;

    setActionError("");
    setDeleting(true);
    try {
      const response = await fetch(
        "/api/studio/results",
        jsonRequest("DELETE", { ids: selectedIds }),
      );
      if (!response.ok) {
        setActionError(await readApiError(response, DELETE_FALLBACK_ERROR));
        return;
      }
      const deletedIds = selectedIds;
      setSelectedIds([]);
      onDeleted(deletedIds);
    } catch {
      setActionError(STUDIO_NETWORK_ERROR);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className={`${cardClass} space-y-4 p-5 sm:p-6`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-zinc-100">
            Bài nộp của học sinh
          </h2>
          <p className="text-sm text-zinc-400">
            {results.length > 0
              ? `${results.length} bài đã lưu.`
              : "Chưa có bài nộp nào."}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="results-search" className="sr-only">
            Tìm học sinh hoặc đề thi
          </label>
          <input
            id="results-search"
            type="search"
            placeholder="Tìm học sinh, lớp, đề thi..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${inputClass} sm:w-64`}
          />
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting || selectedIds.length === 0}
            className={dangerButtonClass}
          >
            {deleting
              ? "Đang xoá..."
              : selectedIds.length > 0
                ? `Xoá đã chọn (${selectedIds.length})`
                : "Xoá đã chọn"}
          </button>
        </div>
      </div>

      {(actionError || error) && (
        <p role="alert" className="text-sm font-medium text-rose-400">
          {actionError || error}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-400">
          {results.length === 0
            ? "Chưa có học sinh nào nộp bài chính thức cho bạn."
            : "Không tìm thấy bài nộp phù hợp."}
        </p>
      ) : (
        <div className="-mx-5 overflow-x-auto sm:-mx-6">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="text-xs tracking-wide text-zinc-400 uppercase">
              <tr className="border-y border-zinc-800">
                <th scope="col" className="w-12 px-5 py-3 sm:px-6">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả bài nộp đang hiển thị"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="h-4 w-4 accent-emerald-500"
                  />
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Học sinh
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Đề thi
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Điểm
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Thời gian
                </th>
                <th scope="col" className="px-3 py-3 font-semibold sm:pr-6">
                  Nộp lúc
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-zinc-800/70 last:border-b-0 hover:bg-zinc-800/40"
                >
                  <td className="px-5 py-3 sm:px-6">
                    <input
                      type="checkbox"
                      aria-label={`Chọn bài nộp của ${row.student_name}`}
                      checked={selectedIds.includes(row.id)}
                      onChange={() => toggleRow(row.id)}
                      className="h-4 w-4 accent-emerald-500"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium text-zinc-100">
                      {row.student_name}
                    </p>
                    {row.student_class && (
                      <p className="text-xs text-zinc-500">
                        Lớp {row.student_class}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3 text-zinc-300">
                    {row.exam_title ?? row.exam_id}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-zinc-100">
                    <span className="font-semibold">{row.score}</span>
                    <span className="text-zinc-500">
                      /{row.total_questions}
                    </span>
                    <span className="ml-2 text-xs text-emerald-400">
                      {formatPercentage(row)}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-zinc-400">
                    {formatDuration(row.duration_seconds)}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-zinc-400 sm:pr-6">
                    {formatSubmittedAt(row.submitted_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
