"use client";

import { useState, type FormEvent } from "react";
import StudioDeleteAccountSection from "@/components/studio/StudioDeleteAccountSection";
import {
  cardClass,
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
const SAVE_FALLBACK_ERROR = "Could not save changes. Please try again.";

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
      setError("Teacher name is required.");
      return;
    }
    if (!REPORT_CODE_PATTERN.test(code)) {
      setError("Report code must be exactly 3 letters or digits.");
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
      setNotice("Changes saved.");
      onUpdated(payload.teacher);
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${cardClass} space-y-5 p-5 sm:p-6`}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-zinc-100">
          Teacher settings
        </h2>
        <p className="text-sm text-zinc-400">
          Students need your name and report code to submit an official exam.
        </p>
      </div>

      <form onSubmit={handleSave} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="settings-name" className={labelClass}>
              Teacher name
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
              Report code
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
            Google Sheets link (optional)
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
            Paste your Apps Script link (ending in /exec) to write scores to
            Google Sheets automatically. Leave empty if you do not use it.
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
          {saving ? "Saving..." : "Save changes"}
        </button>
      </form>

      <StudioDeleteAccountSection onDeleted={onDeleted} />
    </section>
  );
}
