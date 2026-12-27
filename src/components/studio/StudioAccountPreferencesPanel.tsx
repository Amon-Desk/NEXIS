"use client";

import { useState, type FormEvent } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissLabelClass,
  swissMonoClass,
  swissSelectClass,
} from "@/components/ui/swissStyles";
import { CERTIFICATE_LEVELS } from "@/lib/category";
import {
  jsonRequest,
  readApiError,
  STUDIO_NETWORK_ERROR,
} from "@/lib/studioClient";
import type { TeacherProfile, TeacherResponse } from "@/lib/types/studio";
import type { CertificateLevelId } from "@/types/exam";

interface StudioAccountPreferencesPanelProps {
  teacher: TeacherProfile;
  onUpdated: (teacher: TeacherProfile) => void;
}

export default function StudioAccountPreferencesPanel({
  teacher,
  onUpdated,
}: StudioAccountPreferencesPanelProps) {
  const [defaultCertLevel, setDefaultCertLevel] = useState<CertificateLevelId>(
    teacher.pref_default_cert_level,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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
          prefDefaultCertLevel: defaultCertLevel,
        }),
      );
      if (!response.ok) {
        setError(await readApiError(response, "Không lưu được tùy chọn."));
        return;
      }
      const payload = (await response.json()) as TeacherResponse;
      onUpdated(payload.teacher);
      setNotice("Đã lưu tùy chọn mặc định cho tài khoản.");
    } catch {
      setError(STUDIO_NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${swissCardClass} space-y-5`}>
      <header className="space-y-1 border-b border-hub-border pb-3">
        <p
          className={`${swissMonoClass} text-[10px] tracking-[0.16em] text-hub-accent`}
        >
          04 · Không gian mặc định
        </p>
        <h2 className="text-base font-semibold tracking-tight text-hub-text">
          Tùy chọn
        </h2>
      </header>

      <form onSubmit={handleSave} noValidate className="space-y-4">
        <div className="max-w-xs space-y-1.5">
          <label htmlFor="pref-cert-level" className={swissLabelClass}>
            Cấp độ chứng chỉ mặc định
          </label>
          <select
            id="pref-cert-level"
            value={defaultCertLevel}
            onChange={(event) =>
              setDefaultCertLevel(event.target.value as CertificateLevelId)
            }
            className={swissSelectClass}
          >
            {CERTIFICATE_LEVELS.map((level) => (
              <option key={level.id} value={level.id}>
                {level.label}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-hub-muted">
          Tùy chọn áp dụng cho cấp độ chứng chỉ mặc định khi mở Teacher Studio.
        </p>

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

        <SlideButton
          type="submit"
          variant="primary"
          size="sm"
          arrow="none"
          disabled={saving}
        >
          {saving ? "Đang lưu…" : "Lưu tùy chọn"}
        </SlideButton>
      </form>
    </section>
  );
}
