"use client";

import { Fragment, useState } from "react";
import StudioResultRow from "@/components/studio/StudioResultRow";
import StudioSubmissionDetail from "@/components/studio/StudioSubmissionDetail";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissInputClass,
  swissTdClass,
  swissThClass,
} from "@/components/ui/swissStyles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import { matchesQuery } from "@/lib/studioFormat";
import type { ExamResultRow } from "@/lib/types/studio";

const DELETE_FALLBACK_ERROR = "Không xoá được bài nộp. Vui lòng thử lại.";

interface StudioResultsTableProps {
  results: ExamResultRow[];
  /** Message shown when the list could not be loaded. */
  error: string;
  /** Called with the ids that were deleted on the server. */
  onDeleted: (ids: string[]) => void;
  /** Called when a result row is updated (e.g. after manual grading). */
  onUpdated?: (updated: ExamResultRow) => void;
}

/** Submitted results table with search, selection and bulk deletion. */
export default function StudioResultsTable({
  results,
  error,
  onDeleted,
  onUpdated,
}: StudioResultsTableProps) {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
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

  function toggleDetails(id: string) {
    setExpandedId((current) => (current === id ? null : id));
  }

  async function handleDelete() {
    if (deleting || selectedIds.length === 0) return;
    const confirmed = window.confirm(
      `Xoá ${selectedIds.length} bài nộp đã chọn? Thao tác này không hoàn tác được.`,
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
    <section className={`${swissCardClass} space-y-4`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-hub-text">
            Bài nộp của học sinh
          </h2>
          <p className="text-sm text-hub-muted">
            {results.length > 0
              ? `${results.length} bài nộp đã lưu.`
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
            placeholder="Tìm học sinh, lớp, đề thi…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${swissInputClass} sm:w-64`}
          />
          <SlideButton
            variant="danger"
            size="sm"
            onClick={handleDelete}
            disabled={deleting || selectedIds.length === 0}
            arrow="none"
          >
            {deleting
              ? "Đang xoá…"
              : selectedIds.length > 0
                ? `Xoá mục đã chọn (${selectedIds.length})`
                : "Xoá mục đã chọn"}
          </SlideButton>
        </div>
      </div>

      {(actionError || error) && (
        <p role="alert" className="text-sm font-medium text-rose-400">
          {actionError || error}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-hub-muted">
          {results.length === 0
            ? "Chưa có học sinh nào nộp bài cho bạn."
            : "Không có bài nộp nào khớp với từ khoá tìm kiếm."}
        </p>
      ) : (
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className={`${swissThClass} w-12`}>
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả bài nộp đang hiển thị"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="h-4 w-4 accent-hub-accent"
                  />
                </th>
                <th scope="col" className={swissThClass}>
                  Học sinh
                </th>
                <th scope="col" className={swissThClass}>
                  Đề thi
                </th>
                <th scope="col" className={swissThClass}>
                  Điểm
                </th>
                <th scope="col" className={swissThClass}>
                  Thời gian
                </th>
                <th scope="col" className={swissThClass}>
                  Nộp lúc
                </th>
                <th scope="col" className={`${swissThClass} text-right`}>
                  <span className="sr-only">Xem lại</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const expanded = expandedId === row.id;
                return (
                  <Fragment key={row.id}>
                    <StudioResultRow
                      row={row}
                      selected={selectedIds.includes(row.id)}
                      onToggleSelect={toggleRow}
                      expanded={expanded}
                      onToggleDetails={toggleDetails}
                    />
                    {expanded && (
                      <tr>
                        <td colSpan={7} className={`${swissTdClass} p-0`}>
                          <StudioSubmissionDetail
                            row={row}
                            onRowUpdated={onUpdated}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
