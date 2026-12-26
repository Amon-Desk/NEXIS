"use client";

import { useEffect, useMemo, useState } from "react";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissInputClass,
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
import type { TaxonomyDomain, TaxonomyNode } from "@/lib/modular/taxonomy";
import type {
  BlueprintFeasibilityReport,
  ClassificationCoverageReport,
  EditorialDifficulty,
  ExamBlueprint,
  GeneratedExamProvenance,
  MetadataAuditStatus,
  PartModuleRecord,
  QuestionBankRecord,
} from "@/lib/modular/types";
import type {
  CertificateLevelId,
  ExamCategory,
  ExamData,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";
import StudioDropProfilePanel from "./StudioDropProfilePanel";

type Subview = "questions" | "modules" | "blueprints" | "drop-profile";

interface StudioQuestionBankPanelProps {
  category: ExamCategory;
  certificateLevel: CertificateLevelId;
  grade: SchoolGrade;
  semester: SchoolSemester;
}

interface QuestionRow extends QuestionBankRecord {
  examTitle: string;
  partTitle: string;
  promptPreview: string;
}

interface ModuleRow extends PartModuleRecord {
  examTitle: string;
  instructionPreview: string;
  passagePreview: string | null;
}

interface BlueprintEntry {
  blueprint: ExamBlueprint;
  feasibility: BlueprintFeasibilityReport;
}

interface SourceApprovalRow {
  sourceKey: string;
  examId: string;
  level: string;
  category: ExamCategory;
  grade: number | null;
  semester: number | null;
  title: string;
  status: "draft" | "published";
  moduleCount: number;
  verifiedModuleCount: number;
  questionCount: number;
  verifiedQuestionCount: number;
  fullyApproved: boolean;
}

interface QuestionBankPayload {
  canEditMetadata: boolean;
  supabaseConfigured: boolean;
  coverage: ClassificationCoverageReport;
  taxonomy: TaxonomyNode[];
  questions: QuestionRow[];
  modules: ModuleRow[];
  blueprints: BlueprintEntry[];
  sources?: SourceApprovalRow[];
}

interface PreviewState {
  loading: boolean;
  error: string;
  resolvedExam: ExamData | null;
  provenance: GeneratedExamProvenance | null;
}

function statusTagClass(status: MetadataAuditStatus): string {
  switch (status) {
    case "verified":
      return swissTagSuccessClass;
    case "classified":
      return swissTagAccentClass;
    case "needs_review":
      return swissTagWarnClass;
    default:
      return swissTagMutedClass;
  }
}

function statusLabel(status: MetadataAuditStatus): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "classified":
      return "Classified";
    case "needs_review":
      return "Needs review";
    default:
      return "Unclassified";
  }
}

/** Studio "Ngân hàng câu hỏi" workspace: Questions, Part Modules, Blueprints, and Phạm vi sinh đề. */
export default function StudioQuestionBankPanel({
  category,
  certificateLevel,
  grade,
  semester,
}: StudioQuestionBankPanelProps) {
  const [subview, setSubview] = useState<Subview>("questions");
  const [data, setData] = useState<QuestionBankPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Questions filters & selection
  const [qSearch, setQSearch] = useState("");
  const [qCategory, setQCategory] = useState<"all" | "certificate" | "school">("all");
  const [qDomain, setQDomain] = useState<"all" | TaxonomyDomain>("all");
  const [qStatus, setQStatus] = useState<"all" | MetadataAuditStatus>("all");
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null);

  // Curator metadata editor draft keyed by bankId (avoids syncing via useEffect)
  const [metaDraft, setMetaDraft] = useState<{
    bankId: string;
    tags: string;
    difficulty: EditorialDifficulty;
    status: MetadataAuditStatus;
  } | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaFeedback, setMetaFeedback] = useState("");

  // Part Modules filters & selection
  const [mCategory, setMCategory] = useState<"all" | "certificate" | "school">("all");
  const [mMode, setMMode] = useState<"all" | "atomic" | "composable">("all");
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);

  // Blueprints state
  const [selectedBpId, setSelectedBpId] = useState<string>("");
  const [partCountOverrides, setPartCountOverrides] = useState<Record<string, number>>({});
  const [togglingBp, setTogglingBp] = useState(false);
  const [bpToggleFeedback, setBpToggleFeedback] = useState("");
  const [approvingSourceKey, setApprovingSourceKey] = useState<string | null>(null);
  const [approvalFeedback, setApprovalFeedback] = useState("");
  const [preview, setPreview] = useState<PreviewState>({
    loading: false,
    error: "",
    resolvedExam: null,
    provenance: null,
  });

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/studio/question-bank", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as QuestionBankPayload;
      })
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        if (payload.blueprints[0]) {
          setSelectedBpId(payload.blueprints[0].blueprint.blueprintId);
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Không tải được dữ liệu Ngân hàng câu hỏi.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredQuestions = useMemo(() => {
    if (!data) return [];
    const query = qSearch.trim().toLowerCase();
    return data.questions.filter((item) => {
      if (qCategory !== "all" && item.category !== qCategory) return false;
      if (qDomain !== "all" && item.skill !== qDomain) return false;
      if (qStatus !== "all" && item.auditStatus !== qStatus) return false;
      if (query) {
        const hay = `${item.bankId} ${item.examTitle} ${item.promptPreview} ${item.taxonomyTags.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [data, qSearch, qCategory, qDomain, qStatus]);

  const selectedQuestion = useMemo(
    () =>
      data?.questions.find((q) => q.bankId === selectedBankId) ??
      filteredQuestions[0] ??
      null,
    [data, selectedBankId, filteredQuestions],
  );

  const editTags =
    selectedQuestion && metaDraft?.bankId === selectedQuestion.bankId
      ? metaDraft.tags
      : (selectedQuestion?.taxonomyTags.join(", ") ?? "");
  const editDifficulty: EditorialDifficulty =
    selectedQuestion && metaDraft?.bankId === selectedQuestion.bankId
      ? metaDraft.difficulty
      : (selectedQuestion?.difficulty ?? "medium");
  const editStatus: MetadataAuditStatus =
    selectedQuestion && metaDraft?.bankId === selectedQuestion.bankId
      ? metaDraft.status
      : (selectedQuestion?.auditStatus ?? "classified");

  function updateMetaDraft(patch: {
    tags?: string;
    difficulty?: EditorialDifficulty;
    status?: MetadataAuditStatus;
  }) {
    if (!selectedQuestion) return;
    setMetaDraft({
      bankId: selectedQuestion.bankId,
      tags: patch.tags ?? editTags,
      difficulty: patch.difficulty ?? editDifficulty,
      status: patch.status ?? editStatus,
    });
    setMetaFeedback("");
  }

  const filteredModules = useMemo(() => {
    if (!data) return [];
    return data.modules.filter((mod) => {
      if (mCategory !== "all" && mod.category !== mCategory) return false;
      if (mMode !== "all" && mod.compositionMode !== mMode) return false;
      return true;
    });
  }, [data, mCategory, mMode]);

  const selectedModule = useMemo(
    () =>
      data?.modules.find((m) => m.moduleId === selectedModuleId) ??
      filteredModules[0] ??
      null,
    [data, selectedModuleId, filteredModules],
  );

  const activeBlueprintEntry = useMemo(
    () =>
      data?.blueprints.find((b) => b.blueprint.blueprintId === selectedBpId) ??
      data?.blueprints[0] ??
      null,
    [data, selectedBpId],
  );

  async function handleSaveMetadata() {
    if (!selectedQuestion) return;
    setSavingMeta(true);
    setMetaFeedback("");
    try {
      const tags = editTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch("/api/studio/question-bank", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankId: selectedQuestion.bankId,
          taxonomyTags: tags,
          difficulty: editDifficulty,
          auditStatus: editStatus,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMetaFeedback(json.error ?? "Lưu metadata thất bại.");
      } else {
        setMetaFeedback("Đã lưu metadata vào Supabase.");
      }
    } catch {
      setMetaFeedback("Lỗi kết nối khi lưu metadata.");
    } finally {
      setSavingMeta(false);
    }
  }

  const activeBlueprintSources = useMemo(() => {
    if (!data?.sources || !activeBlueprintEntry) return [];
    const bp = activeBlueprintEntry.blueprint;
    return data.sources.filter((src) => {
      if (src.category !== bp.category || src.level !== bp.level) return false;
      if (bp.category === "school") {
        return src.grade === bp.grade && src.semester === bp.semester;
      }
      return true;
    });
  }, [data, activeBlueprintEntry]);

  async function handleApproveSourceExam(sourceKey: string, approved: boolean) {
    setApprovingSourceKey(sourceKey);
    setApprovalFeedback("");
    try {
      const res = await fetch("/api/studio/question-bank/approve-exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceKey, approved }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setApprovalFeedback(json?.error ?? "Không thể cập nhật duyệt đề nguồn.");
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              sources: prev.sources?.map((src) =>
                src.sourceKey === sourceKey
                  ? {
                      ...src,
                      verifiedModuleCount: approved ? src.moduleCount : 0,
                      verifiedQuestionCount: approved ? src.questionCount : 0,
                      fullyApproved: approved && src.status === "published",
                    }
                  : src,
              ),
            }
          : prev,
      );
      setApprovalFeedback(
        approved
          ? `Đã duyệt toàn bộ đề nguồn "${sourceKey}" cho SIMULACRUM.`
          : `Đã hủy duyệt đề nguồn "${sourceKey}".`,
      );
    } catch {
      setApprovalFeedback("Lỗi kết nối khi duyệt đề nguồn.");
    } finally {
      setApprovingSourceKey(null);
    }
  }

  async function handleToggleBlueprintEnabled(blueprintId: string, nextEnabled: boolean) {
    setTogglingBp(true);
    setBpToggleFeedback("");
    try {
      const res = await fetch("/api/studio/question-bank/blueprints", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blueprintId, enabled: nextEnabled }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        enabledForGeneration?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setBpToggleFeedback(json?.error ?? "Không thể cập nhật trạng thái khung đề.");
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              blueprints: prev.blueprints.map((entry) =>
                entry.blueprint.blueprintId === blueprintId
                  ? {
                      ...entry,
                      blueprint: {
                        ...entry.blueprint,
                        enabledForGeneration: Boolean(json.enabledForGeneration),
                      },
                    }
                  : entry,
              ),
            }
          : prev,
      );
      setBpToggleFeedback(
        nextEnabled ? "Đã mở khung đề cho SIMULACRUM." : "Đã tắt khung đề cho SIMULACRUM.",
      );
    } catch {
      setBpToggleFeedback("Lỗi kết nối khi cập nhật trạng thái khung đề.");
    } finally {
      setTogglingBp(false);
    }
  }

  async function handlePreviewBlueprint() {
    if (!activeBlueprintEntry) return;
    setPreview({
      loading: true,
      error: "",
      resolvedExam: null,
      provenance: null,
    });
    try {
      const res = await fetch("/api/studio/question-bank/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blueprintId: activeBlueprintEntry.blueprint.blueprintId,
          partCounts: partCountOverrides,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        errors?: string[];
        resolvedExam?: ExamData;
        provenance?: GeneratedExamProvenance;
      };
      if (!res.ok || !json.ok || !json.resolvedExam) {
        setPreview({
          loading: false,
          error: json.errors?.join(" ") ?? "Không thể biên dịch đề xem trước.",
          resolvedExam: null,
          provenance: null,
        });
        return;
      }
      setPreview({
        loading: false,
        error: "",
        resolvedExam: json.resolvedExam,
        provenance: json.provenance ?? null,
      });
    } catch {
      setPreview({
        loading: false,
        error: "Lỗi kết nối khi biên dịch đề xem trước.",
        resolvedExam: null,
        provenance: null,
      });
    }
  }

  if (loading) {
    return (
      <div className={`${swissPanelClass} p-6 text-xs text-hub-muted`}>
        Đang lập chỉ mục Ngân hàng câu hỏi...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={`${swissPanelClass} border-rose-500/40 p-6 text-xs text-rose-300`}>
        {error || "Không có dữ liệu Ngân hàng câu hỏi."}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact status & subview bar */}
      <div className={`${swissPanelClass} flex flex-wrap items-center justify-between gap-3 p-3`}>
        <div
          role="tablist"
          aria-label="Phân khu Ngân hàng câu hỏi"
          className={swissSegmentedTrackClass}
        >
          {(
            [
              { id: "questions", label: `Questions (${data.questions.length})` },
              { id: "modules", label: `Part Modules (${data.modules.length})` },
              { id: "blueprints", label: `Blueprints (${data.blueprints.length})` },
              { id: "drop-profile", label: "Phạm vi sinh đề" },
            ] as const
          ).map((tab) => {
            const active = subview === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubview(tab.id)}
                className={`inline-flex h-8 items-center px-3 font-mono text-[11px] transition-colors ${swissFocusRing} ${
                  active
                    ? swissActiveControlClass
                    : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={swissTagMutedClass}>
            {data.coverage.totalSources} đề nguồn · {data.coverage.classifiedQuestionPct}% đã phân loại
          </span>
          <span
            className={
              data.supabaseConfigured ? swissTagSuccessClass : swissTagWarnClass
            }
          >
            {data.supabaseConfigured ? "Supabase: Connected" : "Supabase: Chưa cấu hình"}
          </span>
          <span
            className={
              data.canEditMetadata ? swissTagAccentClass : swissTagMutedClass
            }
          >
            {data.canEditMetadata ? "Curator" : "Chỉ xem"}
          </span>
        </div>
      </div>

      {/* SUBVIEW 1: QUESTIONS */}
      {subview === "questions" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className={`${swissPanelClass} flex min-w-0 flex-col lg:col-span-8`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-hub-border p-3">
              <input
                type="search"
                value={qSearch}
                onChange={(e) => setQSearch(e.target.value)}
                placeholder="Tìm theo mã câu, đề, nội dung hoặc tag..."
                className={`${swissInputClass} !min-h-[32px] min-w-[180px] flex-1 !py-1 text-xs`}
              />
              <select
                aria-label="Lọc danh mục"
                value={qCategory}
                onChange={(e) => setQCategory(e.target.value as "all" | "certificate" | "school")}
                className="h-8 border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text"
              >
                <option value="all">Tất cả danh mục</option>
                <option value="school">School</option>
                <option value="certificate">Certificate</option>
              </select>
              <select
                aria-label="Lọc kỹ năng"
                value={qDomain}
                onChange={(e) => setQDomain(e.target.value as "all" | TaxonomyDomain)}
                className="h-8 border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text"
              >
                <option value="all">Tất cả kỹ năng</option>
                <option value="grammar">Grammar</option>
                <option value="vocabulary">Vocabulary</option>
                <option value="phonetics">Phonetics</option>
                <option value="communication">Communication</option>
                <option value="reading">Reading</option>
                <option value="listening">Listening</option>
                <option value="writing">Writing</option>
              </select>
              <select
                aria-label="Lọc trạng thái phân loại"
                value={qStatus}
                onChange={(e) => setQStatus(e.target.value as "all" | MetadataAuditStatus)}
                className="h-8 border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="verified">Verified</option>
                <option value="classified">Classified</option>
                <option value="needs_review">Needs review</option>
                <option value="unclassified">Unclassified</option>
              </select>
            </div>

            <div className="max-h-[480px] overflow-auto">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 bg-hub-surface">
                  <tr>
                    <th className={swissThClass}>Nguồn</th>
                    <th className={swissThClass}>Taxonomy</th>
                    <th className={swissThClass}>Chế độ</th>
                    <th className={swissThClass}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredQuestions.slice(0, 80).map((item) => {
                    const selected = selectedQuestion?.bankId === item.bankId;
                    return (
                      <tr
                        key={item.bankId}
                        onClick={() => {
                          setSelectedBankId(item.bankId);
                          setMetaFeedback("");
                        }}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? "bg-hub-accent/10"
                            : "hover:bg-hub-surface-hover"
                        }`}
                      >
                        <td className={swissTdClass}>
                          <p className="font-mono text-[11px] text-hub-text">
                            {item.source.examId} · {item.source.questionId}
                          </p>
                          <p className="line-clamp-1 text-xs text-hub-muted">
                            {item.promptPreview || item.partTitle}
                          </p>
                        </td>
                        <td className={swissTdClass}>
                          <span className="font-mono text-[11px] text-hub-accent">
                            {item.taxonomyTags[0] ?? "—"}
                          </span>
                        </td>
                        <td className={swissTdClass}>
                          <span className={swissTagMutedClass}>
                            {item.compositionMode}
                          </span>
                        </td>
                        <td className={swissTdClass}>
                          <span className={statusTagClass(item.auditStatus)}>
                            {statusLabel(item.auditStatus)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredQuestions.length > 80 && (
                <p className="border-t border-hub-border px-3 py-2 font-mono text-[10px] text-hub-muted">
                  Đang hiển thị 80 / {filteredQuestions.length} câu khớp bộ lọc.
                </p>
              )}
            </div>
          </div>

          <div className={`${swissPanelClass} space-y-3 p-4 lg:col-span-4`}>
            <p className={`${swissMonoClass} text-[10px] text-hub-muted`}>
              Chi tiết câu hỏi & Metadata
            </p>
            {selectedQuestion ? (
              <div className="space-y-3 text-xs">
                <div className={swissSubPanelClass}>
                  <p className="font-mono text-[11px] text-hub-accent">
                    {selectedQuestion.bankId}
                  </p>
                  <p className="mt-1 text-hub-text">
                    {selectedQuestion.promptPreview || "(Câu hỏi dựa trên tranh/nghe)"}
                  </p>
                  <p className="mt-2 font-mono text-[10px] text-hub-muted">
                    Hash: {selectedQuestion.source.sourceHash.slice(0, 12)} · Origin: {selectedQuestion.source.origin}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block font-mono text-[10px] text-hub-muted uppercase">
                    Taxonomy Tags (phân tách bằng dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={editTags}
                    disabled={!data.canEditMetadata}
                    onChange={(e) => updateMetaDraft({ tags: e.target.value })}
                    className={`${swissInputClass} !min-h-[32px] !py-1 font-mono text-xs`}
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] text-hub-muted uppercase">
                        Độ khó (Editorial)
                      </label>
                      <select
                        value={editDifficulty}
                        disabled={!data.canEditMetadata}
                        onChange={(e) =>
                          updateMetaDraft({
                            difficulty: e.target.value as EditorialDifficulty,
                          })
                        }
                        className="h-8 w-full border border-hub-border bg-hub-bg px-2 font-mono text-xs text-hub-text disabled:opacity-50"
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                        <option value="unclassified">Unclassified</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] text-hub-muted uppercase">
                        Trạng thái
                      </label>
                      <select
                        value={editStatus}
                        disabled={!data.canEditMetadata}
                        onChange={(e) =>
                          updateMetaDraft({
                            status: e.target.value as MetadataAuditStatus,
                          })
                        }
                        className="h-8 w-full border border-hub-border bg-hub-bg px-2 font-mono text-xs text-hub-text disabled:opacity-50"
                      >
                        <option value="unclassified">Unclassified</option>
                        <option value="classified">Classified</option>
                        <option value="needs_review">Needs review</option>
                        <option value="verified">Verified</option>
                      </select>
                    </div>
                  </div>

                  {data.canEditMetadata ? (
                    <button
                      type="button"
                      disabled={savingMeta || !data.supabaseConfigured}
                      onClick={() => void handleSaveMetadata()}
                      className={`h-8 w-full border border-hub-accent bg-hub-accent px-3 font-mono text-xs font-semibold text-hub-accent-fg disabled:opacity-50 ${swissFocusRing}`}
                    >
                      {savingMeta ? "Đang lưu..." : "Lưu metadata vào Supabase"}
                    </button>
                  ) : (
                    <p className="border border-hub-border bg-hub-bg px-2.5 py-2 text-[11px] text-hub-muted">
                      Tài khoản giáo viên ở chế độ chỉ xem metadata. Liên hệ curator để duyệt hoặc chỉnh sửa phân loại toàn hệ thống.
                    </p>
                  )}

                  {metaFeedback && (
                    <p className="font-mono text-[11px] text-hub-accent">
                      {metaFeedback}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-hub-muted">Chọn một câu hỏi để xem chi tiết.</p>
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 2: PART MODULES */}
      {subview === "modules" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className={`${swissPanelClass} flex min-w-0 flex-col lg:col-span-8`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-hub-border p-3">
              <select
                aria-label="Lọc danh mục module"
                value={mCategory}
                onChange={(e) => setMCategory(e.target.value as "all" | "certificate" | "school")}
                className="h-8 border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text"
              >
                <option value="all">Tất cả danh mục</option>
                <option value="school">School</option>
                <option value="certificate">Certificate</option>
              </select>
              <select
                aria-label="Lọc chế độ ghép"
                value={mMode}
                onChange={(e) => setMMode(e.target.value as "all" | "atomic" | "composable")}
                className="h-8 border border-hub-border bg-hub-bg px-2 font-mono text-[11px] text-hub-text"
              >
                <option value="all">Atomic + Composable</option>
                <option value="atomic">Atomic (Nguyên khối)</option>
                <option value="composable">Composable (Tách lẻ)</option>
              </select>
              <span className="ml-auto font-mono text-[11px] text-hub-muted">
                {filteredModules.length} modules
              </span>
            </div>

            <div className="max-h-[480px] overflow-auto">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 bg-hub-surface">
                  <tr>
                    <th className={swissThClass}>Module</th>
                    <th className={swissThClass}>Chế độ</th>
                    <th className={swissThClass}>Số câu</th>
                    <th className={swissThClass}>Tương thích</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredModules.slice(0, 80).map((mod) => {
                    const selected = selectedModule?.moduleId === mod.moduleId;
                    const compat =
                      mod.compatibilityKey ??
                      (mod.profile.profile === "certificate"
                        ? mod.profile.canonicalPartType
                        : mod.profile.blueprintCompatibility[0] ?? "—");
                    return (
                      <tr
                        key={mod.moduleId}
                        onClick={() => setSelectedModuleId(mod.moduleId)}
                        className={`cursor-pointer transition-colors ${
                          selected ? "bg-hub-accent/10" : "hover:bg-hub-surface-hover"
                        }`}
                      >
                        <td className={swissTdClass}>
                          <p className="text-xs font-medium text-hub-text">
                            {mod.examTitle} · {mod.title}
                          </p>
                          <p className="font-mono text-[10px] text-hub-muted">
                            {mod.moduleId}
                          </p>
                        </td>
                        <td className={swissTdClass}>
                          <span
                            className={
                              mod.compositionMode === "composable"
                                ? swissTagAccentClass
                                : swissTagWarnClass
                            }
                          >
                            {mod.compositionMode}
                          </span>
                        </td>
                        <td className={`${swissTdClass} font-mono text-xs tabular-nums`}>
                          {mod.questionCount}
                        </td>
                        <td className={`${swissTdClass} font-mono text-[10px] text-hub-muted`}>
                          {compat}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`${swissPanelClass} space-y-3 p-4 lg:col-span-4`}>
            <p className={`${swissMonoClass} text-[10px] text-hub-muted`}>
              Ngữ cảnh & Phụ thuộc Module
            </p>
            {selectedModule ? (
              <div className="space-y-2.5 text-xs">
                <div className={swissSubPanelClass}>
                  <p className="font-medium text-hub-text">{selectedModule.title}</p>
                  <p className="mt-1 text-hub-muted">
                    {selectedModule.instructionPreview}
                  </p>
                </div>

                {selectedModule.passagePreview && (
                  <div className={swissSubPanelClass}>
                    <p className="mb-1 font-mono text-[10px] text-hub-accent uppercase">
                      Passage Context
                    </p>
                    <p className="text-hub-text">{selectedModule.passagePreview}...</p>
                  </div>
                )}

                <div className="space-y-1 font-mono text-[11px] text-hub-muted">
                  <p>Layout: {selectedModule.layout}</p>
                  <p>Audio: {selectedModule.mediaDependencies.audioPaths.length} file</p>
                  <p>Images: {selectedModule.mediaDependencies.imagePaths.length} file</p>
                  <p>Coordinates: {selectedModule.mediaDependencies.hasCoordinates ? "Yes" : "No"}</p>
                  {selectedModule.mediaDependencies.dependencyBundleKey && (
                    <p className="break-all text-amber-300">
                      Bundle: {selectedModule.mediaDependencies.dependencyBundleKey}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-hub-muted">Chọn một module để kiểm tra.</p>
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 3: BLUEPRINTS */}
      {subview === "blueprints" && activeBlueprintEntry && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className={`${swissPanelClass} space-y-3 p-4 lg:col-span-4`}>
            <p className={`${swissMonoClass} text-[10px] text-hub-muted`}>
              Danh sách Blueprint
            </p>
            <div className="space-y-2">
              {data.blueprints.map((entry) => {
                const active =
                  entry.blueprint.blueprintId ===
                  activeBlueprintEntry.blueprint.blueprintId;
                return (
                  <button
                    key={entry.blueprint.blueprintId}
                    type="button"
                    onClick={() => {
                      setSelectedBpId(entry.blueprint.blueprintId);
                      setPartCountOverrides({});
                      setPreview({
                        loading: false,
                        error: "",
                        resolvedExam: null,
                        provenance: null,
                      });
                    }}
                    className={`w-full border p-3 text-left transition-colors ${swissFocusRing} ${
                      active
                        ? "border-hub-accent bg-hub-accent/10"
                        : "border-hub-border bg-hub-bg hover:border-hub-muted"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-hub-text">
                        {entry.blueprint.blueprintId}
                      </span>
                      <span
                        className={
                          entry.blueprint.enabledForGeneration
                            ? swissTagSuccessClass
                            : swissTagMutedClass
                        }
                      >
                        {entry.blueprint.enabledForGeneration ? "Live" : "Preview"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-hub-muted">
                      {entry.blueprint.title}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`${swissPanelClass} space-y-4 p-4 lg:col-span-8`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hub-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-hub-text">
                  {activeBlueprintEntry.blueprint.title}
                </h3>
                <p className="text-xs text-hub-muted">
                  {activeBlueprintEntry.blueprint.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {data.canEditMetadata && (
                  <button
                    type="button"
                    disabled={togglingBp || !data.supabaseConfigured}
                    onClick={() =>
                      void handleToggleBlueprintEnabled(
                        activeBlueprintEntry.blueprint.blueprintId,
                        !activeBlueprintEntry.blueprint.enabledForGeneration,
                      )
                    }
                    className={`h-8 border px-3 font-mono text-xs font-semibold disabled:opacity-50 ${swissFocusRing} ${
                      activeBlueprintEntry.blueprint.enabledForGeneration
                        ? "border-amber-400/60 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20"
                        : "border-emerald-400/60 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20"
                    }`}
                  >
                    {togglingBp
                      ? "Đang cập nhật..."
                      : activeBlueprintEntry.blueprint.enabledForGeneration
                        ? "Tắt mở thi"
                        : "Mở thi (Admin)"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={preview.loading}
                  onClick={() => void handlePreviewBlueprint()}
                  className={`h-8 border border-hub-accent bg-hub-accent px-3 font-mono text-xs font-semibold text-hub-accent-fg disabled:opacity-50 ${swissFocusRing}`}
                >
                  {preview.loading ? "Đang biên dịch..." : "Xem trước đề sinh"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className={swissTagMutedClass}>
                Admin:{" "}
                {activeBlueprintEntry.blueprint.enabledForGeneration
                  ? "ENABLED"
                  : "DISABLED"}
              </span>
              <span
                className={
                  activeBlueprintEntry.feasibility.technicalState === "READY"
                    ? swissTagSuccessClass
                    : activeBlueprintEntry.feasibility.technicalState ===
                        "INVALID_CONFIGURATION"
                      ? swissTagDangerClass
                      : swissTagWarnClass
                }
              >
                Kỹ thuật:{" "}
                {activeBlueprintEntry.feasibility.technicalState ??
                  (activeBlueprintEntry.feasibility.verifiedPoolFeasible
                    ? "READY"
                    : "INSUFFICIENT_CONTENT")}
              </span>
              {bpToggleFeedback && (
                <span className="font-mono text-hub-accent">{bpToggleFeedback}</span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className={swissThClass}>Part</th>
                    <th className={swissThClass}>Mode</th>
                    <th className={swissThClass}>Yêu cầu</th>
                    <th className={swissThClass}>Pool khả dụng</th>
                    <th className={swissThClass}>Khả thi</th>
                  </tr>
                </thead>
                <tbody>
                  {activeBlueprintEntry.feasibility.parts.map((part) => {
                    const currentCount =
                      partCountOverrides[part.partId] ?? part.requiredCount;
                    const feasible = part.availableCount >= currentCount;
                    return (
                      <tr key={part.partId}>
                        <td className={`${swissTdClass} text-xs`}>{part.title}</td>
                        <td className={swissTdClass}>
                          <span className={swissTagMutedClass}>
                            {part.compositionMode}
                          </span>
                        </td>
                        <td className={swissTdClass}>
                          {part.compositionMode === "composable" ? (
                            <input
                              type="number"
                              min={1}
                              max={50}
                              value={currentCount}
                              onChange={(e) =>
                                setPartCountOverrides((prev) => ({
                                  ...prev,
                                  [part.partId]: Math.max(
                                    1,
                                    Number(e.target.value) || 1,
                                  ),
                                }))
                              }
                              className="h-7 w-16 border border-hub-border bg-hub-bg px-2 font-mono text-xs text-hub-text"
                            />
                          ) : (
                            <span className="font-mono text-xs">1 module</span>
                          )}
                        </td>
                        <td className={`${swissTdClass} font-mono text-xs tabular-nums`}>
                          {part.availableCount}{" "}
                          <span className="text-hub-muted">
                            (verified: {part.verifiedAvailableCount})
                          </span>
                        </td>
                        <td className={swissTdClass}>
                          <span
                            className={
                              feasible ? swissTagSuccessClass : swissTagDangerClass
                            }
                          >
                            {feasible ? "Đủ nguồn" : "Thiếu nguồn"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {activeBlueprintSources.length > 0 && (
              <div className="space-y-2 border-t border-hub-border pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={`${swissMonoClass} text-[10px] text-hub-muted`}>
                    Duyệt nhanh cấp đề nguồn (Exam-Level Approval) ·{" "}
                    {activeBlueprintSources.filter((s) => s.fullyApproved).length}/
                    {activeBlueprintSources.length} đã duyệt
                  </p>
                  {approvalFeedback && (
                    <span className="font-mono text-[11px] text-hub-accent">
                      {approvalFeedback}
                    </span>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto border border-hub-border">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-hub-surface">
                      <tr>
                        <th className={swissThClass}>Đề nguồn</th>
                        <th className={swissThClass}>Xuất bản</th>
                        <th className={swissThClass}>Đã duyệt</th>
                        <th className={`${swissThClass} text-right`}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeBlueprintSources.map((src) => {
                        const isDraft = src.status !== "published";
                        const busy = approvingSourceKey === src.sourceKey;
                        return (
                          <tr key={src.sourceKey}>
                            <td className={swissTdClass}>
                              <span className="font-medium text-hub-text">
                                {src.title}
                              </span>
                              <span className="ml-2 font-mono text-[10px] text-hub-muted">
                                {src.examId}
                              </span>
                            </td>
                            <td className={swissTdClass}>
                              <span
                                className={
                                  isDraft ? swissTagWarnClass : swissTagSuccessClass
                                }
                              >
                                {isDraft ? "Draft" : "Published"}
                              </span>
                            </td>
                            <td className={`${swissTdClass} font-mono text-[11px] tabular-nums`}>
                              {src.verifiedModuleCount}/{src.moduleCount} mod ·{" "}
                              {src.verifiedQuestionCount}/{src.questionCount} câu
                            </td>
                            <td className={`${swissTdClass} text-right`}>
                              {data.canEditMetadata ? (
                                <button
                                  type="button"
                                  disabled={busy || isDraft || !data.supabaseConfigured}
                                  onClick={() =>
                                    void handleApproveSourceExam(
                                      src.sourceKey,
                                      !src.fullyApproved,
                                    )
                                  }
                                  className={`h-7 border px-2 font-mono text-[10px] uppercase disabled:opacity-40 ${swissFocusRing} ${
                                    src.fullyApproved
                                      ? "border-hub-border bg-hub-bg text-hub-muted hover:text-hub-text"
                                      : "border-emerald-400/60 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20"
                                  }`}
                                >
                                  {busy
                                    ? "..."
                                    : isDraft
                                      ? "Cần xuất bản"
                                      : src.fullyApproved
                                        ? "Hủy duyệt"
                                        : "Duyệt đề"}
                                </button>
                              ) : (
                                <span className="font-mono text-[10px] text-hub-muted">
                                  {src.fullyApproved ? "Đã duyệt" : "Chưa duyệt"}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {preview.error && (
              <div className="border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {preview.error}
              </div>
            )}

            {preview.resolvedExam && preview.provenance && (
              <div className={`${swissSubPanelClass} space-y-2`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs font-semibold text-hub-accent">
                    Preview: {preview.resolvedExam.id}
                  </p>
                  <span className="font-mono text-[10px] text-hub-muted">
                    Seed: {preview.provenance.seed} · {preview.provenance.sourceExamIds.length} đề nguồn
                  </span>
                </div>
                <ul className="space-y-1 text-xs text-hub-text">
                  {preview.resolvedExam.parts.map((part) => (
                    <li
                      key={part.id}
                      className="flex items-center justify-between border-b border-hub-border/60 py-1 last:border-b-0"
                    >
                      <span>{part.title}</span>
                      <span className="font-mono text-[11px] text-hub-muted">
                        {part.questions.length} câu (#{part.questions[0]?.number}–#{part.questions[part.questions.length - 1]?.number})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 4: TEACHER DROP PROFILE (Phạm vi sinh đề) */}
      {subview === "drop-profile" && (
        <StudioDropProfilePanel
          category={category}
          certificateLevel={certificateLevel}
          grade={grade}
          semester={semester}
        />
      )}
    </div>
  );
}
