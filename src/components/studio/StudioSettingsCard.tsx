"use client";

import { useState, type FormEvent } from "react";
import {
  cardClass,
  dangerButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/ui/styles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type { TeacherProfile, TeacherResponse } from "@/lib/types/studio";

const REPORT_CODE_PATTERN = /^[A-Z0-9]{3}$/;
const SAVE_FALLBACK_ERROR = "Không thể lưu thay đổi. Vui lòng thử lại.";
const DELETE_FALLBACK_ERROR = "Không thể xoá tài khoản. Vui lòng thử lại.";
const DELETE_CONFIRM =
  "Xoá tài khoản Teacher Studio và toàn bộ bài nộp đã lưu? Hành động này không thể hoàn tác.";

interface StudioSettingsCardProps {
  teacher: TeacherProfile;
  /** Called with the fresh profile after a successful save. */
  onUpdated: (teacher: TeacherProfile) => void;
  /** Called once the account has been deleted and the session is gone. */
  onDeleted: () => void;
}

/** Settings card: teacher name, report code, Sheets webhook and account deletion. */
export default function StudioSettingsCard({
  teacher,
  onUpdated,
  onDeleted,
}: StudioSettingsCardProps) {
  const [name, setName] = useState(teacher.name);
  const [reportCode, setReportCode] = useState(teacher.report_code);
  const [webhook, setWebhook] = useState(teacher.sheets_webhook_url ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError("");
    setNotice("");

    const trimmedName = name.trim();
    const code = reportCode.trim().toUpperCase();
    if (!trimmedName) {
      setError("Tên giáo viên không được để trống.");
      return;
    }
    if (!REPORT_CODE_PATTERN.test(code)) {
      setError("Mã báo bài phải gồm đúng 3 ký tự chữ hoặc số.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        "/api/studio/me",
        jsonRequest("PATCH", {
          name: trimmedName,
          reportCode: code,
          sheetsWebhookUrl: webhook.trim(),
        }),
      );

      if (!response.ok) {
        setError(await readApiError(response, SAVE_FALLBACK_ERROR));
        return;
      }

      const payload = (await response.json()) as TeacherResponse;
      setName(payload.teacher.name);
      setReportCode(payload.teacher.report_code);
      setWebhook(payload.teacher.sheets_webhook_url ?? "");
      setNotice("Đã lưu thay đổi.");
      onUpdated(payload.teacher);
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (deleting) return;
    if (!window.confirm(DELETE_CONFIRM)) return;

    setError("");
    setNotice("");
    setDeleting(true);
    try {
      const response = await fetch("/api/studio/me", { method: "DELETE" });
      if (!response.ok) {
        setError(await readApiError(response, DELETE_FALLBACK_ERROR));
        return;
      }
      onDeleted();
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className={`${cardClass} space-y-5 p-5 sm:p-6`}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-zinc-100">
          Cài đặt giáo viên
        </h2>
        <p className="text-sm text-zinc-400">
          Học sinh cần tên của bạn và mã báo bài để nộp bài chính thức.
        </p>
      </div>

      <form onSubmit={handleSave} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="settings-name" className={labelClass}>
              Tên giáo viên
            </label>
            <input
              id="settings-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-code" className={labelClass}>
              Mã báo bài
            </label>
            <input
              id="settings-code"
              name="reportCode"
              type="text"
              autoComplete="off"
              maxLength={3}
              value={reportCode}
              onChange={(event) =>
                setReportCode(
                  event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 3),
                )
              }
              className={`${inputClass} tracking-[0.3em] uppercase`}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="settings-webhook" className={labelClass}>
            Liên kết Google Sheets (không bắt buộc)
          </label>
          <input
            id="settings-webhook"
            name="sheetsWebhookUrl"
            type="url"
            autoComplete="off"
            placeholder="https://script.google.com/macros/s/.../exec"
            value={webhook}
            onChange={(event) => setWebhook(event.target.value)}
            className={inputClass}
          />
          <p className="text-xs text-zinc-500">
            Dán liên kết Apps Script (kết thúc bằng /exec) để tự động ghi điểm
            vào Google Sheets. Để trống nếu bạn không dùng.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-rose-400">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm font-medium text-emerald-400">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className={primaryButtonClass}
        >
          {saving ? "Đang lưu..." : "Lưu thay đổi"}
        </button>
      </form>

      <div className="space-y-2 border-t border-zinc-800 pt-4">
        <h3 className="text-sm font-semibold text-zinc-200">Xoá tài khoản</h3>
        <p className="text-xs text-zinc-500">
          Toàn bộ bài nộp đã lưu sẽ bị xoá và học sinh không thể nộp bài cho bạn
          nữa.
        </p>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className={dangerButtonClass}
        >
          {deleting ? "Đang xoá..." : "Xoá tài khoản"}
        </button>
      </div>
    </section>
  );
}
