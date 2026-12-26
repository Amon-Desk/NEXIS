"use client";

import { useState, type FormEvent } from "react";
import { ExternalLinkIcon } from "@/components/studio/StudioAccountIcons";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissSubPanelClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagSuccessClass,
} from "@/components/ui/swissStyles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type {
  SheetsTestResponse,
  TeacherProfile,
  TeacherResponse,
} from "@/lib/types/studio";

interface StudioAccountSheetsPanelProps {
  teacher: TeacherProfile;
  onUpdated: (teacher: TeacherProfile) => void;
}

function formatTestedAt(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function StudioAccountSheetsPanel({
  teacher,
  onUpdated,
}: StudioAccountSheetsPanelProps) {
  const [spreadsheetUrl, setSpreadsheetUrl] = useState(
    teacher.sheets_spreadsheet_url ?? "",
  );
  const [webhookUrl, setWebhookUrl] = useState(
    teacher.sheets_webhook_url ?? "",
  );
  const [worksheetName, setWorksheetName] = useState(
    teacher.sheets_worksheet_name ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnectConfirm, setDisconnectConfirm] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const hasLinkedSheets = Boolean(
    teacher.sheets_webhook_url || teacher.sheets_spreadsheet_url,
  );

  const statusTag = !hasLinkedSheets ? (
    <span className={swissTagMutedClass}>Chưa liên kết</span>
  ) : teacher.sheets_last_test_status === "connected" ? (
    <span className={swissTagSuccessClass}>Đã kết nối</span>
  ) : teacher.sheets_last_test_status === "error" ? (
    <span className={swissTagDangerClass}>Lỗi kết nối</span>
  ) : (
    <span className={swissTagMutedClass}>Chưa kiểm tra</span>
  );

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch(
        "/api/studio/me",
        jsonRequest("PATCH", {
          sheetsSpreadsheetUrl: spreadsheetUrl.trim(),
          sheetsWebhookUrl: webhookUrl.trim(),
          sheetsWorksheetName: worksheetName.trim(),
        }),
      );
      if (!response.ok) {
        setError(
          await readApiError(response, "Không lưu được cấu hình Google Sheets."),
        );
        return;
      }

      const payload = (await response.json()) as TeacherResponse;
      onUpdated(payload.teacher);
      setSpreadsheetUrl(payload.teacher.sheets_spreadsheet_url ?? "");
      setWebhookUrl(payload.teacher.sheets_webhook_url ?? "");
      setWorksheetName(payload.teacher.sheets_worksheet_name ?? "");
      setNotice(
        "Đã lưu cấu hình Google Sheets. Các bài nộp mới sẽ được chuyển tới đích vừa cập nhật.",
      );
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  async function handleTestConnection() {
    if (testing) return;
    setError("");
    setNotice("");
    setTesting(true);
    try {
      const response = await fetch(
        "/api/studio/sheets/test",
        jsonRequest("POST", {
          sheetsWebhookUrl: webhookUrl.trim(),
          sheetsSpreadsheetUrl: spreadsheetUrl.trim(),
          sheetsWorksheetName: worksheetName.trim(),
        }),
      );
      if (!response.ok) {
        setError(
          await readApiError(response, "Không kiểm tra được kết nối Google Sheets."),
        );
        return;
      }
      const payload = (await response.json()) as SheetsTestResponse;
      if (payload.teacher) onUpdated(payload.teacher);
      if (payload.connected) {
        setNotice(payload.message);
      } else {
        setError(payload.message);
      }
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setTesting(false);
    }
  }

  async function handleDisconnect() {
    if (disconnecting) return;
    setError("");
    setNotice("");
    setDisconnecting(true);
    try {
      const response = await fetch("/api/studio/sheets/disconnect", {
        method: "POST",
      });
      if (!response.ok) {
        setError(
          await readApiError(response, "Không ngắt được kết nối Google Sheets."),
        );
        return;
      }
      const payload = (await response.json()) as TeacherResponse;
      onUpdated(payload.teacher);
      setSpreadsheetUrl("");
      setWebhookUrl("");
      setWorksheetName("");
      setDisconnectConfirm(false);
      setNotice(
        "Đã ngắt kết nối Google Sheets. Toàn bộ kết quả lịch sử trong Studio và trang tính gốc vẫn được giữ nguyên.",
      );
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <section className={`${swissCardClass} space-y-5`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hub-border pb-3">
        <div className="space-y-1">
          <p
            className={`${swissMonoClass} text-[10px] tracking-[0.16em] text-hub-accent`}
          >
            03 · Đồng bộ kết quả
          </p>
          <h2 className="text-base font-semibold tracking-tight text-hub-text">
            Google Sheets
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {statusTag}
          {teacher.sheets_spreadsheet_url && (
            <a
              href={teacher.sheets_spreadsheet_url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-[2px] border border-hub-border bg-hub-bg px-2.5 font-mono text-[10px] tracking-[0.1em] text-hub-text uppercase transition-colors hover:border-hub-accent ${swissFocusRing}`}
            >
              <ExternalLinkIcon className="h-3.5 w-3.5" />
              Mở Spreadsheet
            </a>
          )}
        </div>
      </header>

      {teacher.sheets_last_tested_at && (
        <p className="font-mono text-[11px] text-hub-muted">
          Kiểm tra gần nhất: {formatTestedAt(teacher.sheets_last_tested_at)}
          {teacher.sheets_last_test_error
            ? ` · ${teacher.sheets_last_test_error}`
            : ""}
        </p>
      )}

      <form onSubmit={handleSave} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="sheets-spreadsheet-url" className={swissLabelClass}>
            Liên kết Google Spreadsheet
          </label>
          <input
            id="sheets-spreadsheet-url"
            type="url"
            autoComplete="off"
            placeholder="https://docs.google.com/spreadsheets/d/..."
            value={spreadsheetUrl}
            onChange={(event) => {
              setSpreadsheetUrl(event.target.value);
              if (error) setError("");
            }}
            className={`${swissInputClass} font-mono`}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-1.5">
            <label htmlFor="sheets-webhook-url" className={swissLabelClass}>
              Liên kết Apps Script Webhook (ghi dữ liệu)
            </label>
            <input
              id="sheets-webhook-url"
              type="url"
              autoComplete="off"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={webhookUrl}
              onChange={(event) => {
                setWebhookUrl(event.target.value);
                if (error) setError("");
              }}
              className={`${swissInputClass} font-mono`}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sheets-worksheet-name" className={swissLabelClass}>
              Tên trang tính (Worksheet)
            </label>
            <input
              id="sheets-worksheet-name"
              type="text"
              autoComplete="off"
              placeholder="VD: KetQua"
              value={worksheetName}
              onChange={(event) => {
                setWorksheetName(event.target.value);
                if (error) setError("");
              }}
              className={swissInputClass}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-xs font-medium text-emerald-400">
            {notice}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <SlideButton
            type="submit"
            variant="primary"
            size="sm"
            arrow="none"
            disabled={saving || testing || disconnecting}
          >
            {saving ? "Đang lưu…" : "Lưu cấu hình"}
          </SlideButton>

          <SlideButton
            type="button"
            variant="secondary"
            size="sm"
            arrow="none"
            disabled={testing || saving || !webhookUrl.trim()}
            onClick={handleTestConnection}
          >
            {testing ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
          </SlideButton>

          {hasLinkedSheets && !disconnectConfirm && (
            <button
              type="button"
              disabled={saving || testing}
              onClick={() => setDisconnectConfirm(true)}
              className={`ml-auto inline-flex min-h-[34px] items-center rounded-[2px] border border-hub-border bg-hub-bg px-3 font-mono text-[11px] tracking-[0.1em] text-hub-muted uppercase transition-colors hover:border-rose-500/60 hover:text-rose-300 ${swissFocusRing}`}
            >
              Ngắt kết nối
            </button>
          )}
        </div>
      </form>

      {disconnectConfirm && (
        <div
          role="group"
          aria-label="Xác nhận ngắt kết nối Google Sheets"
          className={`${swissSubPanelClass} space-y-3 border-amber-400/50`}
        >
          <p className="text-xs leading-relaxed text-hub-text">
            Ngắt liên kết Google Sheets? Các bài nộp mới sẽ vẫn được lưu trong
            Teacher Studio nhưng không gửi sang Google Sheets nữa. Toàn bộ kết
            quả cũ và tệp Google Spreadsheet của bạn sẽ không bị xóa.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <SlideButton
              type="button"
              variant="danger"
              size="sm"
              arrow="none"
              disabled={disconnecting}
              onClick={handleDisconnect}
            >
              {disconnecting ? "Đang ngắt…" : "Xác nhận ngắt kết nối"}
            </SlideButton>
            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="none"
              disabled={disconnecting}
              onClick={() => setDisconnectConfirm(false)}
            >
              Hủy
            </SlideButton>
          </div>
        </div>
      )}
    </section>
  );
}
