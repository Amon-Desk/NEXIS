"use client";

import { useEffect, useMemo, useState } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissActiveControlClass,
  swissInsetFocusRing,
  swissMonoClass,
  swissPanelClass,
  swissSegmentedTrackClass,
  swissSubPanelClass,
  swissTagAccentClass,
  swissTagDangerClass,
  swissTagMutedClass,
  swissTagSuccessClass,
  swissTagWarnClass,
  swissTdClass,
  swissThClass,
} from "@/components/ui/swissStyles";
import type {
  BlueprintFeasibilityReport,
  GeneratedExamProvenance,
  SimulacrumAvailabilityState,
  SkillScope,
  SourceWeight,
} from "@/lib/modular/types";
import type {
  CertificateLevelId,
  ExamCategory,
  ExamData,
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
  supportedSkillScopes?: Array<{ id: SkillScope; label: string }>;
  feasibility: BlueprintFeasibilityReport | null;
  teacherReadinessState?: SimulacrumAvailabilityState;
}

interface TestRunState {
  loading: boolean;
  error: string;
  resolvedExam: ExamData | null;
  provenance: GeneratedExamProvenance | null;
  teacherReadinessState: SimulacrumAvailabilityState | null;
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
  { value: 0, label: "OFF" },
  { value: 1, label: "ON" },
  { value: 3, label: "PRIORITY" },
];

function readinessTagClass(state: SimulacrumAvailabilityState): string {
  switch (state) {
    case "READY":
      return swissTagSuccessClass;
    case "INSUFFICIENT_CONTENT":
      return swissTagWarnClass;
    case "INVALID_CONFIGURATION":
      return swissTagDangerClass;
    case "DISABLED":
    default:
      return swissTagMutedClass;
  }
}

/**
 * Per-Teacher SIMULACRUM Controller ("Phạm vi sinh đề"):
 * - Sparse allowlist semantics: default OFF (0), ON (1), PRIORITY (3).
 * - Category-scoped Turn All ON / Turn All OFF controls.
 * - Teacher-specific 4-state readiness indicator & actionable diagnostics.
 * - Disposable Test Run previewing the exact Teacher-Directed compilation rules.
 */
export default function StudioDropProfilePanel({
  category,
  certificateLevel,
  grade,
  semester,
}: StudioDropProfilePanelProps) {
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [data, setData] = useState<DropProfilePayload | null>(null);
  const [weights, setWeights] = useState<Record<string, SourceWeight>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [testRunScope, setTestRunScope] = useState<{
    query: string;
    scope: SkillScope;
  }>({ query: "", scope: "full" });
  const [testRun, setTestRun] = useState<TestRunState>({
    loading: false,
    error: "",
    resolvedExam: null,
    provenance: null,
    teacherReadinessState: null,
  });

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

  const loading = loadedQuery !== queryString;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(`/api/studio/drop-profile?${queryString}`, {
          cache: "no-store",
        });
        const json = (await res.json().catch(() => null)) as
          | (DropProfilePayload & { error?: string })
          | null;
        if (cancelled) return;
        if (!res.ok || !json || !Array.isArray(json.sources)) {
          setData(null);
          setError(json?.error ?? "Không tải được Bộ điều khiển SIMULACRUM.");
          return;
        }
        setError("");
        setFeedback("");
        setTestRun({
          loading: false,
          error: "",
          resolvedExam: null,
          provenance: null,
          teacherReadinessState: null,
        });
        setData(json);
        const nextWeights: Record<string, SourceWeight> = {};
        for (const src of json.sources) {
          nextWeights[src.sourceKey] = src.weight;
        }
        setWeights(nextWeights);
      } catch {
        if (!cancelled) {
          setData(null);
          setError("Lỗi kết nối khi tải Bộ điều khiển SIMULACRUM.");
        }
      } finally {
        if (!cancelled) {
          setLoadedQuery(queryString);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [queryString]);

  const dirty = useMemo(() => {
    if (!data) return false;
    return data.sources.some(
      (src) => (weights[src.sourceKey] ?? 0) !== src.weight,
    );
  }, [data, weights]);

  const activeCounts = useMemo(() => {
    if (!data) {
      return { off: 0, on: 0, priority: 0, enabled: 0, enabledQuestions: 0 };
    }
    let off = 0;
    let on = 0;
    let priority = 0;
    let enabledQuestions = 0;
    for (const src of data.sources) {
      const w = weights[src.sourceKey] ?? 0;
      if (w === 3) {
        priority += 1;
        enabledQuestions += src.questionCount;
      } else if (w === 1) {
        on += 1;
        enabledQuestions += src.questionCount;
      } else {
        off += 1;
      }
    }
    return {
      off,
      on,
      priority,
      enabled: on + priority,
      enabledQuestions,
    };
  }, [data, weights]);

  function handleTurnAll(targetWeight: 0 | 1) {
    if (!data) return;
    const next: Record<string, SourceWeight> = {};
    for (const src of data.sources) {
      next[src.sourceKey] = targetWeight;
    }
    setWeights(next);
    setFeedback("");
  }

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
        teacherReadinessState?: SimulacrumAvailabilityState;
      } | null;

      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể lưu Bộ điều khiển SIMULACRUM.");
        return;
      }

      setData((prev) =>
        prev
          ? {
              ...prev,
              version: json.profile?.version ?? prev.version + 1,
              hasCustomProfile: true,
              feasibility: json.feasibility ?? prev.feasibility,
              teacherReadinessState:
                json.teacherReadinessState ?? prev.teacherReadinessState,
              sources: prev.sources.map((src) => ({
                ...src,
                weight: weights[src.sourceKey] ?? 0,
              })),
            }
          : prev,
      );
      setFeedback("Đã lưu Bộ điều khiển SIMULACRUM cho tài khoản của bạn.");
    } catch {
      setError("Lỗi kết nối khi lưu Bộ điều khiển SIMULACRUM.");
    } finally {
      setSaving(false);
    }
  }

  const effectiveTestRunScope: SkillScope =
    category === "certificate" && testRunScope.query === queryString
      ? testRunScope.scope
      : "full";

  async function handleTestRun() {
    if (!data || testRun.loading) return;
    setTestRun({
      loading: true,
      error: "",
      resolvedExam: null,
      provenance: null,
      teacherReadinessState: null,
    });
    try {
      const res = await fetch("/api/studio/drop-profile/test-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          ...(category === "school"
            ? { grade, semester }
            : { level: certificateLevel, skillScope: effectiveTestRunScope }),
          sourceWeights: weights,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        errors?: string[];
        teacherReadinessState?: SimulacrumAvailabilityState;
        feasibility?: BlueprintFeasibilityReport | null;
        provenance?: GeneratedExamProvenance;
        resolvedExam?: ExamData;
      } | null;

      if (json?.feasibility) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                feasibility: json.feasibility ?? prev.feasibility,
                teacherReadinessState:
                  json.teacherReadinessState ?? prev.teacherReadinessState,
              }
            : prev,
        );
      }

      if (!res.ok || !json?.ok || !json.resolvedExam) {
        setTestRun({
          loading: false,
          error:
            json?.errors?.join(" ") ??
            json?.error ??
            "Không thể chạy thử với danh sách nguồn đề hiện tại.",
          resolvedExam: null,
          provenance: null,
          teacherReadinessState: json?.teacherReadinessState ?? null,
        });
        return;
      }

      setTestRun({
        loading: false,
        error: "",
        resolvedExam: json.resolvedExam,
        provenance: json.provenance ?? null,
        teacherReadinessState: json.teacherReadinessState ?? null,
      });
    } catch {
      setTestRun({
        loading: false,
        error: "Lỗi kết nối khi chạy Test Run.",
        resolvedExam: null,
        provenance: null,
        teacherReadinessState: null,
      });
    }
  }

  if (loading) {
    return (
      <div className={`${swissPanelClass} p-5`}>
        <p className={`${swissMonoClass} text-xs text-hub-muted`}>
          Đang tải Bộ điều khiển SIMULACRUM…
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
  const teacherState: SimulacrumAvailabilityState =
    data.teacherReadinessState ??
    (feasibility?.verifiedPoolFeasible ? "READY" : "INSUFFICIENT_CONTENT");

  return (
    <div className="space-y-4">
      <div className={`${swissPanelClass} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hub-border pb-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold tracking-tight text-hub-text">
                SIMULACRUM Controller · {data.scopeLabel}
              </h3>
              <span className={readinessTagClass(teacherState)}>
                {teacherState}
              </span>
              <span
                className={
                  data.hasCustomProfile
                    ? swissTagAccentClass
                    : swissTagMutedClass
                }
              >
                {data.hasCustomProfile ? `v${data.version}` : "Mặc định (OFF)"}
              </span>
            </div>
            <p className="text-xs text-hub-muted">
              Chọn đề nguồn được phép sinh đề khi học sinh nhập mã nộp bài của
              bạn. Đề mới xuất bản mặc định ở trạng thái OFF (0) cho đến khi bạn
              bật ON (1) hoặc PRIORITY (3x).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="none"
              onClick={() => handleTurnAll(1)}
              disabled={saving || data.sources.length === 0}
            >
              Turn All ON
            </SlideButton>
            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="none"
              onClick={() => handleTurnAll(0)}
              disabled={saving || data.sources.length === 0}
            >
              Turn All OFF
            </SlideButton>
            {category === "certificate" &&
              (data.supportedSkillScopes?.length ?? 0) > 1 && (
                <select
                  aria-label="Phạm vi kỹ năng Test Run"
                  value={effectiveTestRunScope}
                  onChange={(e) =>
                    setTestRunScope({
                      query: queryString,
                      scope: e.target.value as SkillScope,
                    })
                  }
                  className="h-8 border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text"
                >
                  {data.supportedSkillScopes!.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            <SlideButton
              type="button"
              variant="secondary"
              size="sm"
              arrow="none"
              onClick={() => void handleTestRun()}
              disabled={testRun.loading || !data.blueprint}
            >
              {testRun.loading ? "Đang chạy thử…" : "Test Run"}
            </SlideButton>
            <SlideButton
              type="button"
              variant="primary"
              size="sm"
              arrow="none"
              onClick={() => void handleSave()}
              disabled={saving || !dirty || !data.supabaseConfigured}
            >
              {saving ? "Đang lưu…" : "Lưu cấu hình"}
            </SlideButton>
          </div>
        </div>

        {/* Teacher-level readiness & pool counts */}
        <div className={`${swissSubPanelClass} space-y-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className={`${swissMonoClass} text-[10px] tracking-[0.14em] text-hub-muted`}
            >
              Teacher Readiness ·{" "}
              {data.blueprint ? data.blueprint.title : "Chưa có Blueprint"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className={swissTagAccentClass}>
                Đã bật: {activeCounts.enabled}/{data.sources.length}
              </span>
              <span className={swissTagMutedClass}>
                PRIORITY (3x): {activeCounts.priority} · ON (1x):{" "}
                {activeCounts.on} · OFF: {activeCounts.off}
              </span>
            </div>
          </div>

          {activeCounts.enabled === 0 && (
            <p className="text-xs text-amber-300">
              Bạn chưa bật đề nguồn nào trong phạm vi này. Học sinh nhập mã nộp
              bài của bạn sẽ nhận trạng thái INSUFFICIENT_CONTENT cho đến khi
              bạn bật đủ nguồn đề và lưu cấu hình.
            </p>
          )}

          {feasibility && feasibility.missingRequirements.length > 0 && (
            <ul className="space-y-1 text-xs text-rose-300">
              {feasibility.missingRequirements.map((msg) => (
                <li key={msg}>• {msg}</li>
              ))}
            </ul>
          )}

          {!data.supabaseConfigured && (
            <p className="text-xs text-amber-300">
              Supabase chưa được cấu hình — chưa thể lưu cấu hình giáo viên.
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

        {testRun.error && (
          <div
            role="alert"
            className="border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300"
          >
            <p className="font-mono text-[10px] uppercase">Test Run thất bại</p>
            <p className="mt-1">{testRun.error}</p>
          </div>
        )}

        {testRun.resolvedExam && testRun.provenance && (
          <div className={`${swissSubPanelClass} space-y-2 border-hub-accent/40`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-xs font-semibold text-hub-accent">
                Disposable Test Run · {testRun.resolvedExam.id}
              </p>
              <span className="font-mono text-[10px] text-hub-muted">
                Seed: {testRun.provenance.seed} ·{" "}
                {testRun.provenance.sourceExamIds.length} đề nguồn (không lưu DB)
              </span>
            </div>
            <p className="font-mono text-[11px] text-hub-muted">
              Nguồn đã chọn: {testRun.provenance.sourceExamIds.join(", ")}
            </p>
            <ul className="space-y-1 text-xs text-hub-text">
              {testRun.resolvedExam.parts.map((part) => (
                <li
                  key={part.id}
                  className="flex items-center justify-between border-b border-hub-border/60 py-1 last:border-b-0"
                >
                  <span>{part.title}</span>
                  <span className="font-mono text-[11px] text-hub-muted">
                    {part.questions.length} câu (#{part.questions[0]?.number}–#
                    {part.questions[part.questions.length - 1]?.number})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.sources.length === 0 ? (
          <p className="py-4 text-sm text-hub-muted">
            Chưa có đề nguồn đã xuất bản trong phạm vi {data.scopeLabel}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className={swissThClass}>
                    Đề nguồn (Đã xuất bản)
                  </th>
                  <th scope="col" className={swissThClass}>
                    Module
                  </th>
                  <th scope="col" className={swissThClass}>
                    Câu hỏi
                  </th>
                  <th scope="col" className={`${swissThClass} text-right`}>
                    Trạng thái (OFF / ON / PRIORITY)
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.sources.map((src) => {
                  const currentWeight = weights[src.sourceKey] ?? 0;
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
                          aria-label={`Trạng thái SIMULACRUM cho ${src.title}`}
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
                                      ? "bg-hub-bg font-semibold text-hub-muted"
                                      : opt.value === 3
                                        ? swissActiveControlClass
                                        : "bg-emerald-500/20 font-semibold text-emerald-200"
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
