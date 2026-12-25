"use client";

import { useState, type FormEvent } from "react";
import StudioDeleteAccountSection from "@/components/studio/StudioDeleteAccountSection";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissInputClass,
  swissLabelClass,
} from "@/components/ui/swissStyles";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type { TeacherProfile, TeacherResponse } from "@/lib/types/studio";

const REPORT_CODE_PATTERN = /^[A-Z0-9]{3}$/;
const SAVE_FALLBACK_ERROR = "Không lưu được thay đổi. Vui lòng thử lại.";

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
      setError("Vui lòng nhập tên giáo viên.");
      return;
    }
    if (!REPORT_CODE_PATTERN.test(code)) {
      setError("Mã báo cáo phải gồm đúng 3 chữ cái hoặc chữ số.");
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

  return (
    <section className={`${swissCardClass} space-y-5`}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight text-hub-text">
          Thông tin giáo viên
        </h2>
        <p className="text-sm text-hub-muted">
          Học sinh cần tên và mã báo cáo của bạn để nộp bài chính thức.
        </p>
      </div>

      <form onSubmit={handleSave} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="settings-name" className={swissLabelClass}>
              Tên giáo viên
            </label>
            <input
              id="settings-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={swissInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-code" className={swissLabelClass}>
              Mã báo cáo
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
              className={`${swissInputClass} font-mono tracking-[0.3em] uppercase`}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="settings-webhook" className={swissLabelClass}>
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
            className={`${swissInputClass} font-mono`}
          />
          <p className="text-xs text-hub-muted">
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

        <SlideButton type="submit" disabled={saving} arrow="none">
          {saving ? "Đang lưu…" : "Lưu thay đổi"}
        </SlideButton>
      </form>

      <StudioDeleteAccountSection onDeleted={onDeleted} />
    </section>
  );
}
