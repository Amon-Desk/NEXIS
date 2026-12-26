"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissSubPanelClass,
} from "@/components/ui/swissStyles";

const dangerFocusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-hub-bg";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type { ExamResultRow, TeacherProfile } from "@/lib/types/studio";

const PIN_REGEX = /^\d{4}$/;

interface StudioAccountDeletePanelProps {
  teacher: TeacherProfile;
  results: ExamResultRow[];
  onDeleted: () => void;
}

function escapeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function downloadResultsCsv(teacher: TeacherProfile, results: ExamResultRow[]) {
  const headers = [
    "submitted_at",
    "student_name",
    "student_class",
    "exam_id",
    "exam_title",
    "score",
    "total_questions",
    "percentage",
    "duration_seconds",
  ];
  const lines = [
    headers.join(","),
    ...results.map((row) =>
      [
        row.submitted_at,
        row.student_name,
        row.student_class ?? "",
        row.exam_id,
        row.exam_title ?? "",
        row.score,
        row.total_questions,
        row.percentage ?? "",
        row.duration_seconds ?? "",
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];

  // UTF-8 BOM ensures Vietnamese characters display cleanly in Excel.
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `nexis-results-${teacher.report_code.toLowerCase()}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Fifth Account section: Xóa tài khoản.
 * Uses restrained red accents and sharp NEXIS geometry without category accent
 * colors or decorative glow.
 */
export default function StudioAccountDeletePanel({
  teacher,
  results,
  onDeleted,
}: StudioAccountDeletePanelProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const canConfirm =
    !deleting && PIN_REGEX.test(pin) && confirmText.trim() === "DELETE";

  useEffect(() => {
    if (!dialogOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deleting) {
        setDialogOpen(false);
        setPin("");
        setConfirmText("");
        setError("");
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dialogOpen, deleting]);

  async function handleConfirmDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canConfirm) return;

    setError("");
    setDeleting(true);
    try {
      const response = await fetch(
        "/api/studio/me",
        jsonRequest("DELETE", {
          pin,
          confirmation: confirmText.trim(),
        }),
      );
      if (!response.ok) {
        setError(
          await readApiError(response, "Không thể xóa tài khoản. Vui lòng thử lại."),
        );
        return;
      }

      setDialogOpen(false);
      onDeleted();
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="rounded-[2px] border border-rose-500/40 bg-hub-surface p-4 sm:p-5 space-y-4">
      <header className="space-y-1 border-b border-rose-500/30 pb-3">
        <p
          className={`${swissMonoClass} text-[10px] tracking-[0.16em] text-rose-400`}
        >
          05 · Thao tác không thể hoàn tác
        </p>
        <h2 className="text-base font-semibold tracking-tight text-hub-text">
          Xóa tài khoản
        </h2>
      </header>

      <div className="space-y-2 text-xs leading-relaxed text-hub-muted">
        <p>
          Xóa tài khoản sẽ thu hồi ngay mọi phiên đăng nhập, vô hiệu hóa vĩnh
          viễn mã nộp bài{" "}
          <span className="font-mono text-hub-text">{teacher.report_code}</span>{" "}
          (không cấp lại cho giáo viên khác), ngắt liên kết Google Sheets mà
          không xóa tệp Spreadsheet gốc, và xóa thông tin cá nhân cùng tùy chọn
          của bạn.
        </p>
        <p>
          Các đề thi dùng chung trên NEXIS Hub vẫn được giữ nguyên. Nếu bạn cần
          lưu trữ bảng điểm học sinh, hãy xuất dữ liệu trước khi tiếp tục.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => downloadResultsCsv(teacher, results)}
          className={`inline-flex min-h-[36px] items-center rounded-[2px] border border-hub-border bg-hub-bg px-3 font-mono text-[11px] tracking-[0.1em] text-hub-text uppercase transition-colors hover:border-hub-muted ${swissFocusRing}`}
        >
          Xuất kết quả (.CSV · {results.length})
        </button>

        {!dialogOpen && (
          <button
            type="button"
            onClick={() => {
              setPin("");
              setConfirmText("");
              setError("");
              setDialogOpen(true);
            }}
            className={`inline-flex min-h-[36px] items-center rounded-[2px] border border-rose-500/60 bg-rose-500/10 px-3.5 font-mono text-[11px] font-semibold tracking-[0.1em] text-rose-300 uppercase transition-colors hover:bg-rose-500/20 ${dangerFocusRing}`}
          >
            Xóa tài khoản
          </button>
        )}
      </div>

      {dialogOpen && (
        <form
          onSubmit={handleConfirmDelete}
          noValidate
          role="dialog"
          aria-label="Xác nhận xóa tài khoản"
          className={`${swissSubPanelClass} space-y-4 border-rose-500/50 bg-rose-500/5`}
        >
          <div className="space-y-1.5 text-xs leading-relaxed text-rose-200">
            <p className="font-semibold text-rose-300">
              Xác nhận xóa vĩnh viễn tài khoản giáo viên
            </p>
            <ul className="list-disc space-y-1 pl-4 text-rose-200/90">
              <li>Tất cả phiên đăng nhập hiện tại sẽ bị chấm dứt ngay lập tức.</li>
              <li>
                Mã nộp bài <span className="font-mono">{teacher.report_code}</span>{" "}
                sẽ ngừng hoạt động vĩnh viễn và học sinh không thể nộp bài nữa.
              </li>
              <li>
                Liên kết Google Sheets sẽ bị ngắt (tệp Google Spreadsheet gốc
                không bị xóa).
              </li>
              <li>
                Thông tin cá nhân và tùy chọn sẽ bị xóa; đề thi dùng chung trên
                Hub không bị ảnh hưởng.
              </li>
            </ul>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="delete-pin" className={swissLabelClass}>
                Nhập lại mã PIN hiện tại (4 số)
              </label>
              <input
                id="delete-pin"
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={4}
                value={pin}
                onChange={(event) => {
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 4));
                  if (error) setError("");
                }}
                className={`${swissInputClass} font-mono tracking-[0.3em] focus:border-rose-400`}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="delete-confirm-text" className={swissLabelClass}>
                Nhập DELETE để xác nhận
              </label>
              <input
                id="delete-confirm-text"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="DELETE"
                value={confirmText}
                onChange={(event) => {
                  setConfirmText(event.target.value);
                  if (error) setError("");
                }}
                className={`${swissInputClass} font-mono tracking-[0.12em] focus:border-rose-400`}
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!canConfirm}
              className={`inline-flex min-h-[36px] items-center rounded-[2px] border border-rose-500/70 bg-rose-600/80 px-4 font-mono text-[11px] font-semibold tracking-[0.1em] text-white uppercase transition-colors hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-40 ${dangerFocusRing}`}
            >
              {deleting ? "Đang xóa tài khoản…" : "Xác nhận xóa vĩnh viễn"}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setDialogOpen(false);
                setPin("");
                setConfirmText("");
                setError("");
              }}
              className={`inline-flex min-h-[36px] items-center rounded-[2px] border border-hub-border bg-hub-bg px-3.5 font-mono text-[11px] tracking-[0.1em] text-hub-muted uppercase transition-colors hover:border-hub-muted hover:text-hub-text ${swissFocusRing}`}
            >
              Hủy
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
