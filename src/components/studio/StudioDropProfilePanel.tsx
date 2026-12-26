"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissActiveControlClass,
  swissInsetFocusRing,
  swissMonoClass,
  swissPanelClass,
  swissSegmentedTrackClass,
  swissSubPanelClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagSuccessClass,
  swissTagWarnClass,
  swissTdClass,
  swissThClass,
} from "@/components/ui/swissStyles";
import type {
  BlueprintFeasibilityReport,
  SourceWeight,
} from "@/lib/modular/types";
import type {
  CertificateLevelId,
  ExamCategory,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

interface DropSourceItem {
  sourceKey: string;
  examId: string;
  level: string;
  title: string;
  moduleCount: number;
  verifiedModuleCount: number;
  questionCount: number;
  verifiedQuestionCount: number;
  weight: SourceWeight;
}

interface DropProfilePayload {
  scopeKey: string;
  scopeLabel: string;
  version: number;
  hasCustomProfile: boolean;
  supabaseConfigured: boolean;
  sources: DropSourceItem[];
  blueprint: {
    blueprintId: string;
    version: number;
    title: string;
    enabledForGeneration: boolean;
  } | null;
  feasibility: BlueprintFeasibilityReport | null;
}

interface StudioDropProfilePanelProps {
  category: ExamCategory;
  certificateLevel: CertificateLevelId;
  grade: SchoolGrade;
  semester: SchoolSemester;
}

const WEIGHT_OPTIONS: ReadonlyArray<{
  value: SourceWeight;
  label: string;
}> = [
  { value: 0, label: "Loại bỏ" },
  { value: 1, label: "Bình thường" },
  { value: 2, label: "Ưu tiên" },
];

/**
 * Studio "Phạm vi sinh đề" (Teacher Drop Profile) panel:
 * Lets the signed-in teacher configure per-source selection weights
 * (Excluded=0, Normal=1, Preferred=2) for the currently selected Hub/Studio
 * scope without altering global Question Bank metadata.
 */
export default function StudioDropProfilePanel({
  category,
  certificateLevel,
  grade,
  semester,
}: StudioDropProfilePanelProps) {
  const [data, setData] = useState<DropProfilePayload | null>(null);
  const [weights, setWeights] = useState<Record<string, SourceWeight>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("category", category);
    if (category === "school") {
      params.set("grade", String(grade));
      params.set("semester", String(semester));
    } else {
      params.set("level", certificateLevel);
    }
    return params.toString();
  }, [category, certificateLevel, grade, semester]);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(`/api/studio/drop-profile?${queryString}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as
        | (DropProfilePayload & { error?: string })
        | null;
      if (!res.ok || !json || !Array.isArray(json.sources)) {
        setError(json?.error ?? "Không tải được Phạm vi sinh đề.");
        return;
      }
      setData(json);
      const nextWeights: Record<string, SourceWeight> = {};
      for (const src of json.sources) {
        nextWeights[src.sourceKey] = src.weight;
      }
      setWeights(nextWeights);
    } catch {
      setError("Lỗi kết nối khi tải Phạm vi sinh đề.");
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const dirty = useMemo(() => {
    if (!data) return false;
    return data.sources.some(
      (src) => (weights[src.sourceKey] ?? 1) !== src.weight,
    );
  }, [data, weights]);

  const activeCounts = useMemo(() => {
    if (!data) return { excluded: 0, normal: 0, preferred: 0, remainingQuestions: 0 };
    let excluded = 0;
    let normal = 0;
    let preferred = 0;
    let remainingQuestions = 0;
    for (const src of data.sources) {
      const w = weights[src.sourceKey] ?? 1;
      if (w === 0) excluded += 1;
      else if (w === 2) {
        preferred += 1;
        remainingQuestions += src.questionCount;
      } else {
        normal += 1;
        remainingQuestions += src.questionCount;
      }
    }
    return { excluded, normal, preferred, remainingQuestions };
  }, [data, weights]);

  async function handleSave() {
    if (!data || saving) return;
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch("/api/studio/drop-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          ...(category === "school"
            ? { grade, semester }
            : { level: certificateLevel }),
          sourceWeights: weights,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        profile?: { version: number };
        feasibility?: BlueprintFeasibilityReport | null;
      } | null;

      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể lưu Phạm vi sinh đề.");
        return;
      }

      setData((prev) =>
        prev
          ? {
              ...prev,
              version: json.profile?.version ?? prev.version + 1,
              hasCustomProfile: true,
              feasibility: json.feasibility ?? prev.feasibility,
              sources: prev.sources.map((src) => ({
                ...src,
                weight: weights[src.sourceKey] ?? 1,
              })),
            }
          : prev,
      );
      setFeedback("Đã lưu Phạm vi sinh đề cho tài khoản của bạn.");
    } catch {
      setError("Lỗi kết nối khi lưu Phạm vi sinh đề.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (!data || resetting) return;
    setResetting(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(`/api/studio/drop-profile?${queryString}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => null)) as
        | (DropProfilePayload & { ok?: boolean; error?: string })
        | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể đặt lại cấu hình mặc định.");
        return;
      }
      setData(json);
      const resetWeights: Record<string, SourceWeight> = {};
      for (const src of json.sources) {
        resetWeights[src.sourceKey] = 1;
      }
      setWeights(resetWeights);
      setFeedback("Đã đặt lại tất cả nguồn đề về mức Bình thường (mặc định).");
    } catch {
      setError("Lỗi kết nối khi đặt lại mặc định.");
    } finally {
      setResetting(false);
    }
  }

  if (loading) {
    return (
      <div className={`${swissPanelClass} p-5`}>
        <p className={`${swissMonoClass} text-xs text-hub-muted`}>
          Đang tải Phạm vi sinh đề…
        </p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className={`${swissPanelClass} p-5`}>
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      </div>
    );
  }

  if (!data) return null;

  const feasibility = data.feasibility;

  return (
    <div className="space-y-4">
      <div className={`${swissPanelClass} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hub-border pb-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold tracking-tight text-hub-text">
                Phạm vi sinh đề · {data.scopeLabel}
              </h3>
              <span
                className={
                  data.hasCustomProfile
                    ? swissTagSuccessClass
                    : swissTagMutedClass
                }
              >
                {data.hasCustomProfile ? `v${data.version}` : "Mặc định"}
              </span>
            </div>
            <p className="text-xs text-hub-muted">
              Cấu hình riêng cho tài khoản của bạn khi học sinh nhập mã nộp bài
              ở chế độ Thi mô phỏng. Không làm thay đổi Ngân hàng câu hỏi chung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="none"
              onClick={() => void handleReset()}
              disabled={resetting || saving}
            >
              {resetting ? "Đang đặt lại…" : "Đặt lại mặc định"}
            </SlideButton>
            <SlideButton
              type="button"
              variant="primary"
              size="sm"
              arrow="none"
              onClick={() => void handleSave()}
              disabled={saving || resetting || !dirty || !data.supabaseConfigured}
            >
              {saving ? "Đang lưu…" : "Lưu cấu hình"}
            </SlideButton>
          </div>
        </div>

        {/* Pool feasibility summary */}
        <div className={`${swissSubPanelClass} space-y-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className={`${swissMonoClass} text-[10px] tracking-[0.14em] text-hub-muted`}
            >
              Khả năng tổ hợp đề ·{" "}
              {data.blueprint ? data.blueprint.title : "Chưa có Blueprint"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className={swissTagMutedClass}>
                Ưu tiên: {activeCounts.preferred} · Bình thường:{" "}
                {activeCounts.normal} · Loại bỏ: {activeCounts.excluded}
              </span>
              {feasibility && (
                <span
                  className={
                    feasibility.verifiedPoolFeasible
                      ? swissTagSuccessClass
                      : feasibility.feasible
                        ? swissTagWarnClass
                        : swissTagDangerClass
                  }
                >
                  {feasibility.verifiedPoolFeasible
                    ? "Đủ nguồn xác minh"
                    : feasibility.feasible
                      ? "Thiếu nguồn đã xác minh"
                      : "Không đủ nguồn"}
                </span>
              )}
            </div>
          </div>

          {feasibility && feasibility.missingRequirements.length > 0 && (
            <ul className="space-y-1 text-xs text-rose-300">
              {feasibility.missingRequirements.map((msg) => (
                <li key={msg}>• {msg}</li>
              ))}
            </ul>
          )}

          {!data.supabaseConfigured && (
            <p className="text-xs text-amber-300">
              Supabase chưa được cấu hình — chưa thể lưu Phạm vi sinh đề.
            </p>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            {error}
          </p>
        )}

        {feedback && (
          <p
            role="status"
            className="border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
          >
            {feedback}
          </p>
        )}

        {data.sources.length === 0 ? (
          <p className="py-4 text-sm text-hub-muted">
            Chưa có đề nguồn tương thích trong phạm vi {data.scopeLabel}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className={swissThClass}>
                    Đề nguồn
                  </th>
                  <th scope="col" className={swissThClass}>
                    Module
                  </th>
                  <th scope="col" className={swissThClass}>
                    Câu hỏi
                  </th>
                  <th scope="col" className={`${swissThClass} text-right`}>
                    Trọng số sinh đề
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.sources.map((src) => {
                  const currentWeight = weights[src.sourceKey] ?? 1;
                  return (
                    <tr
                      key={src.sourceKey}
                      className="transition-colors hover:bg-hub-surface-hover"
                    >
                      <td className={swissTdClass}>
                        <p className="font-medium text-hub-text">{src.title}</p>
                        <p className="font-mono text-[11px] text-hub-muted">
                          {src.examId}
                        </p>
                      </td>
                      <td
                        className={`${swissTdClass} font-mono text-xs whitespace-nowrap text-hub-muted tabular-nums`}
                      >
                        {src.moduleCount}
                        {src.verifiedModuleCount > 0 && (
                          <span className="ml-1 text-emerald-400">
                            ({src.verifiedModuleCount} xác minh)
                          </span>
                        )}
                      </td>
                      <td
                        className={`${swissTdClass} font-mono text-xs whitespace-nowrap text-hub-muted tabular-nums`}
                      >
                        {src.questionCount}
                      </td>
                      <td className={`${swissTdClass} text-right`}>
                        <div
                          role="group"
                          aria-label={`Trọng số cho ${src.title}`}
                          className={`${swissSegmentedTrackClass} inline-flex`}
                        >
                          {WEIGHT_OPTIONS.map((opt, idx) => {
                            const active = currentWeight === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={active}
                                onClick={() => {
                                  setWeights((prev) => ({
                                    ...prev,
                                    [src.sourceKey]: opt.value,
                                  }));
                                  setFeedback("");
                                }}
                                className={`min-h-[30px] px-2.5 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors ${swissInsetFocusRing} ${
                                  idx > 0 ? "border-l border-hub-border" : ""
                                } ${
                                  active
                                    ? opt.value === 0
                                      ? "bg-rose-500/20 font-semibold text-rose-200"
                                      : opt.value === 2
                                        ? swissActiveControlClass
                                        : "bg-hub-bg font-semibold text-hub-text"
                                    : "text-hub-muted hover:text-hub-text"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
