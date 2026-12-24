"use client";

import { Fragment, useState } from "react";
import StudioResultRow from "@/components/studio/StudioResultRow";
import StudioSubmissionDetail from "@/components/studio/StudioSubmissionDetail";
import {
  cardClass,
  dangerButtonClass,
  inputClass,
} from "@/components/ui/styles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import { matchesQuery } from "@/lib/studioFormat";
import type { ExamResultRow } from "@/lib/types/studio";

const DELETE_FALLBACK_ERROR = "Could not delete submissions. Please try again.";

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
      `Delete ${selectedIds.length} selected submissions? This cannot be undone.`,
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
            Student submissions
          </h2>
          <p className="text-sm text-zinc-400">
            {results.length > 0
              ? `${results.length} saved submissions.`
              : "No submissions yet."}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="results-search" className="sr-only">
            Search students or exams
          </label>
          <input
            id="results-search"
            type="search"
            placeholder="Search student, class, exam..."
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
              ? "Deleting..."
              : selectedIds.length > 0
                ? `Delete selected (${selectedIds.length})`
                : "Delete selected"}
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
            ? "No student has submitted an exam to you yet."
            : "No submissions match your search."}
        </p>
      ) : (
        <div className="-mx-5 overflow-x-auto sm:-mx-6">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="text-xs tracking-wide text-zinc-400 uppercase">
              <tr className="border-y border-zinc-800">
                <th scope="col" className="w-12 px-5 py-3 sm:px-6">
                  <input
                    type="checkbox"
                    aria-label="Select all visible submissions"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="h-4 w-4 accent-emerald-500"
                  />
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Student
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Exam
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Score
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Time
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Submitted
                </th>
                <th scope="col" className="px-3 py-3 text-right font-semibold sm:pr-6">
                  <span className="sr-only">Review</span>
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
                      <tr className="border-b border-zinc-800/70 last:border-b-0">
                        <td colSpan={7} className="p-0">
                          <StudioSubmissionDetail row={row} />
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
